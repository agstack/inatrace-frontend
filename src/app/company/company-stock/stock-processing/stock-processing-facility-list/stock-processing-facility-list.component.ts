import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { BehaviorSubject, combineLatest, Observable } from 'rxjs';
import { map, switchMap, take, tap } from 'rxjs/operators';
import { GlobalEventManagerService } from '../../../../core/global-event-manager.service';
import { AuthService } from '../../../../core/auth.service';
import { FacilityControllerService } from '../../../../../api/api/facilityController.service';
import { ProcessingActionControllerService } from '../../../../../api/api/processingActionController.service';
import { ApiPaginatedResponseApiFacility } from '../../../../../api/model/apiPaginatedResponseApiFacility';
import { ApiPaginatedListApiFacility } from '../../../../../api/model/apiPaginatedListApiFacility';
import { ApiFacility } from '../../../../../api/model/apiFacility';
import { ApiUserGet } from '../../../../../api/model/apiUserGet';
import { ApiProcessingAction } from '../../../../../api/model/apiProcessingAction';
import { ApiPaginatedResponseApiProcessingAction } from '../../../../../api/model/apiPaginatedResponseApiProcessingAction';

@Component({
    selector: 'app-stock-processing-facility-list',
    templateUrl: './stock-processing-facility-list.component.html',
    styleUrls: ['./stock-processing-facility-list.component.scss'],
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: false
})
export class StockProcessingFacilityListComponent implements OnInit {

  @Input()
  reloadPingList$ = new BehaviorSubject<boolean>(false);

  @Input()
  companyId: number;

  @Output()
  showing = new EventEmitter<number>();

  @Output()
  countAll = new EventEmitter<number>();

  allFacilities = 0;
  showedFacilities = 0;

  facilities$: Observable<ApiPaginatedListApiFacility>;

  displayedFacilities: ApiFacility[] = [];
  draftOrder: ApiFacility[] = [];
  reordering = false;
  savingOrder = false;
  canReorder = false;

  processingActions: ApiProcessingAction[] = [];

  constructor(
    private globalEventsManager: GlobalEventManagerService,
    private facilityControllerService: FacilityControllerService,
    private processingActionControllerService: ProcessingActionControllerService,
    private authService: AuthService
  ) { }

  ngOnInit(): void {

    this.authService.userProfile$.pipe(take(1)).subscribe((user: ApiUserGet) => {
      this.canReorder = !!user && (
        user.role === ApiUserGet.RoleEnum.SYSTEMADMIN ||
        !!user.companyIdsAdmin?.includes(this.companyId)
      );
    });

    this.facilities$ = combineLatest([this.reloadPingList$])
      .pipe(
        tap(() => this.globalEventsManager.showLoading(true)),
        switchMap(() => this.processingActionControllerService.listProcessingActionsByCompany(this.companyId)),
        tap((res: ApiPaginatedResponseApiProcessingAction) => {
          if (res) {
            this.processingActions = res.data.items;
          }
        }),
        switchMap(() => this.loadEntityList()),
        map((res: ApiPaginatedResponseApiFacility) => {
          if (res) {
            this.showedFacilities = res.data.count;
            this.showing.emit(this.showedFacilities);
            this.arrangeFacilities(res.data.items);
            return res.data;
          } else {
            return null;
          }
        }),
        tap((res) => {
          if (res) {
            this.allFacilities = res.count;
          } else {
            this.allFacilities = 0;
          }
          this.countAll.emit(this.allFacilities);
          this.globalEventsManager.showLoading(false);
        })
      );
  }

  loadEntityList(): Observable<ApiPaginatedResponseApiFacility> {
    return this.facilityControllerService.listFacilitiesByCompanyByMap({ id: this.companyId, limit: 1000 });
  }

  /**
   * Builds the single ordered list used by the Processing screen. Companies that never
   * configured an order keep the previous category + name order; facilities without an
   * explicit order are appended after the configured ones.
   */
  arrangeFacilities(facilities: ApiFacility[]) {

    this.displayedFacilities = [...(facilities ?? [])].sort((a, b) => this.compareFacilities(a, b));

    if (!this.reordering) {
      this.draftOrder = [...this.displayedFacilities];
    }
  }

  startReorder() {
    if (!this.canReorder || this.displayedFacilities.length < 2) {
      return;
    }
    this.draftOrder = [...this.displayedFacilities];
    this.reordering = true;
  }

  cancelReorder() {
    this.reordering = false;
    this.draftOrder = [];
  }

  moveFacility(index: number, direction: number) {
    const target = index + direction;
    if (target < 0 || target >= this.draftOrder.length) {
      return;
    }

    const reordered = [...this.draftOrder];
    [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
    this.draftOrder = reordered;
  }

  async saveOrder() {
    if (!this.reordering || this.savingOrder) {
      return;
    }

    this.savingOrder = true;
    this.globalEventsManager.showLoading(true);

    try {
      const response = await this.facilityControllerService.reorderFacilities(
        this.companyId,
        { facilityIds: this.draftOrder.map(facility => facility.id) }
      ).pipe(take(1)).toPromise();

      if (!response || response.status !== 'OK' || !response.data) {
        throw new Error(response?.errorMessage || 'Reorder failed');
      }

      this.arrangeFacilities(response.data);
      this.reordering = false;
      this.draftOrder = [];
      this.globalEventsManager.push({
        notificationType: 'success',
        title: $localize`:@@stockProcessingFacilityList.reorder.successTitle:Order saved`,
        message: $localize`:@@stockProcessingFacilityList.reorder.successMessage:The processing area order was updated.`
      });
    } catch (error) {
      console.error('Failed to reorder processing facilities', error);
      this.globalEventsManager.push({
        notificationType: 'error',
        title: $localize`:@@stockProcessingFacilityList.reorder.errorTitle:Could not save the order`,
        message: $localize`:@@stockProcessingFacilityList.reorder.errorMessage:Please try again.`
      });
    } finally {
      this.savingOrder = false;
      this.globalEventsManager.showLoading(false);
    }
  }

  private compareFacilities(a: ApiFacility, b: ApiFacility): number {
    const orderA = a.displayOrder;
    const orderB = b.displayOrder;

    if (orderA != null && orderB != null && orderA !== orderB) {
      return orderA - orderB;
    }
    if (orderA != null && orderB == null) {
      return -1;
    }
    if (orderA == null && orderB != null) {
      return 1;
    }

    const categoryDifference = this.categoryRank(a) - this.categoryRank(b);
    if (categoryDifference !== 0) {
      return categoryDifference;
    }

    return (a.name ?? '').localeCompare(b.name ?? '');
  }

  /**
   * Rank used when no company order is configured. It reproduces the grouping that the
   * Processing screen had before the order became configurable.
   */
  private categoryRank(facility: ApiFacility): number {
    switch (facility.facilityType?.code) {
      case 'WASHING_STATION':
      case 'DRYING_BED':
      case 'BENEFICIO_HUMEDO':
        return 1;
      case 'STORAGE':
      case 'ALMACEN':
        return 2;
      case 'HULLING_STATION':
      case 'MAQUILADO_CAFE':
      case 'BENEFICIO_SECO':
        return 3;
      case 'GREEN_COFFEE_STORAGE':
      case 'ALMACEN_CAFE_ORO':
        return 4;
      case 'ROASTED_COFFEE_STORAGE':
        return 5;
      default:
        return 6;
    }
  }
}
