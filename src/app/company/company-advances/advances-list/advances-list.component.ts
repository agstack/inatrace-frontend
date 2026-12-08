import { ChangeDetectionStrategy, Component, OnInit } from '@angular/core';
import { UntypedFormControl } from '@angular/forms';
import { BehaviorSubject, combineLatest, Observable } from 'rxjs';
import { debounceTime, distinctUntilChanged, map, shareReplay, startWith, switchMap, take, tap } from 'rxjs/operators';
import { AuthService } from '../../../core/auth.service';
import { GlobalEventManagerService } from '../../../core/global-event-manager.service';
import { NgbModalImproved } from '../../../core/ngb-modal-improved/ngb-modal-improved.service';
import { SelectedUserCompanyService } from '../../../core/selected-user-company.service';
import { SortOption, SortOrder } from '../../../shared/result-sorter/result-sorter-types';
import { EnumSifrant } from '../../../shared-services/enum-sifrant';
import { CompanyUserCustomersByRoleService } from '../../../shared-services/company-user-customers-by-role.service';
import { CompanyCollectingFacilitiesService } from '../../../shared-services/company-collecting-facilities.service';
import { AdvancePaymentControllerService } from '../../../../api/api/advancePaymentController.service';
import { CompanyControllerService } from '../../../../api/api/companyController.service';
import { FacilityControllerService } from '../../../../api/api/facilityController.service';
import { ApiAdvancePayment } from '../../../../api/model/apiAdvancePayment';
import { ApiCompanyUser } from '../../../../api/model/apiCompanyUser';
import { ApiPaginatedListApiAdvancePayment } from '../../../../api/model/apiPaginatedListApiAdvancePayment';
import { formatDateWithDots } from '../../../../shared/utils';
import { AdvanceFormModalComponent } from '../advance-form-modal/advance-form-modal.component';
import { AdvanceDetailModalComponent } from '../advance-detail-modal/advance-detail-modal.component';
import CompanyRoleEnum = ApiCompanyUser.CompanyRoleEnum;
import StatusEnum = ApiAdvancePayment.StatusEnum;

@Component({
  selector: 'app-advances-list',
  templateUrl: './advances-list.component.html',
  styleUrls: ['./advances-list.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class AdvancesListComponent implements OnInit {

  readonly statusEnum = StatusEnum;
  readonly sortOptions: SortOption[] = [
    {
      key: 'farmer',
      name: $localize`:@@advances.sort.farmer:Farmer`,
      inactive: true
    },
    {
      key: 'collectionPoint',
      name: $localize`:@@advances.sort.collectionPoint:Collection point`,
      inactive: true
    },
    {
      key: 'season',
      name: $localize`:@@advances.sort.season:Season`
    },
    {
      key: 'advanceDate',
      name: $localize`:@@advances.sort.advanceDate:Advance date`,
      defaultSortOrder: 'DESC'
    },
    {
      key: 'amount',
      name: $localize`:@@advances.sort.amount:Amount`
    },
    {
      key: 'deducted',
      name: $localize`:@@advances.sort.deducted:Deducted`,
      inactive: true
    },
    {
      key: 'open',
      name: $localize`:@@advances.sort.open:Open`,
      inactive: true
    },
    {
      key: 'status',
      name: $localize`:@@advances.sort.status:Status`,
      inactive: true
    },
    {
      key: 'actions',
      name: $localize`:@@advances.sort.actions:Actions`,
      inactive: true
    }
  ];

  readonly pageSize = 10;

  companyId: number;
  canApprove = false;
  page = 1;

  seasonFilter = new UntypedFormControl('');
  farmerFilter = new UntypedFormControl(null);
  collectionPointFilter = new UntypedFormControl(null);
  statusFilter = new UntypedFormControl(null);

  farmersCodebook: CompanyUserCustomersByRoleService;
  collectionPointCodebook: CompanyCollectingFacilitiesService;
  statusCodebook = EnumSifrant.fromObject(this.statusTypes);

  advances$: Observable<ApiPaginatedListApiAdvancePayment>;

  private page$ = new BehaviorSubject<number>(1);
  private sorting$ = new BehaviorSubject<{ sortBy: string, sort: SortOrder }>({
    sortBy: 'advanceDate',
    sort: 'DESC'
  });
  constructor(
      private authService: AuthService,
      private selectedUserCompanyService: SelectedUserCompanyService,
      private companyControllerService: CompanyControllerService,
      private facilityControllerService: FacilityControllerService,
      private advancePaymentControllerService: AdvancePaymentControllerService,
      private globalEventManager: GlobalEventManagerService,
      private modalService: NgbModalImproved
  ) {
  }

  async ngOnInit(): Promise<void> {
    const company = await this.selectedUserCompanyService.selectedCompanyProfile$.pipe(take(1)).toPromise();
    this.companyId = company?.id;
    if (!this.companyId) {
      return;
    }

    this.farmersCodebook = new CompanyUserCustomersByRoleService(
        this.companyControllerService, this.companyId, 'FARMER');
    this.collectionPointCodebook = new CompanyCollectingFacilitiesService(
        this.facilityControllerService, this.companyId);

    await this.resolveRole();

    this.advances$ = combineLatest([
      this.page$,
      this.sorting$,
      this.seasonFilter.valueChanges.pipe(startWith(this.seasonFilter.value), debounceTime(300), distinctUntilChanged()),
      this.farmerFilter.valueChanges.pipe(startWith(this.farmerFilter.value)),
      this.collectionPointFilter.valueChanges.pipe(startWith(this.collectionPointFilter.value)),
      this.statusFilter.valueChanges.pipe(startWith(this.statusFilter.value))
    ]).pipe(
        tap(() => this.globalEventManager.showLoading(true)),
        switchMap(([page, sorting, season, farmer, collectionPoint, status]) =>
            this.advancePaymentControllerService.listAdvancePaymentsByMap({
              id: this.companyId,
              limit: this.pageSize,
              offset: (page - 1) * this.pageSize,
              sortBy: sorting.sortBy,
              sort: sorting.sort,
              season: season || undefined,
              farmerId: farmer?.id,
              collectionPointId: collectionPoint?.id,
              status: status || undefined
            })),
        tap({
          next: () => this.globalEventManager.showLoading(false),
          error: () => this.globalEventManager.showLoading(false)
        }),
        map(response => response?.data),
        shareReplay(1)
    );
  }

  onPageChange(page: number): void {
    this.page = page;
    this.page$.next(page);
  }

  changeSort(event: { key: string, sortOrder: SortOrder }): void {
    this.page = 1;
    this.page$.next(1);
    this.sorting$.next({ sortBy: event.key, sort: event.sortOrder });
  }

  onFilterChange(): void {
    this.page = 1;
    this.page$.next(1);
  }

  newAdvance(): Promise<void> {
    return this.openForm(null);
  }

  editAdvance(advance: ApiAdvancePayment): Promise<void> {
    return this.openForm(advance);
  }

  async viewAdvance(advance: ApiAdvancePayment): Promise<void> {
    const modal = this.modalService.open(AdvanceDetailModalComponent, {
      size: 'lg',
      centered: true,
      backdrop: 'static'
    }, {
      advanceId: advance.id,
      canApprove: this.canApprove
    });
    await modal.result;
    this.reload();
  }

  statusLabel(status: string): string {
    switch (status) {
      case StatusEnum.RECORDED:
        return $localize`:@@advances.status.recorded:Recorded`;
      case StatusEnum.CONFIRMED:
        return $localize`:@@advances.status.confirmed:Confirmed`;
      case StatusEnum.REVERSED:
        return $localize`:@@advances.status.reversed:Reversed`;
      default:
        return status ?? '';
    }
  }

  formatDate(date: string): string {
    return formatDateWithDots(date);
  }

  private async openForm(advance: ApiAdvancePayment | null): Promise<void> {
    const modal = this.modalService.open(AdvanceFormModalComponent, {
      size: 'lg',
      centered: true,
      backdrop: 'static'
    }, {
      companyId: this.companyId,
      farmersCodebook: this.farmersCodebook,
      collectionPointCodebook: this.collectionPointCodebook,
      advance
    });
    const result = await modal.result;
    if (result) {
      this.reload();
    }
  }

  private async resolveRole(): Promise<void> {
    const user = await this.authService.userProfile$.pipe(take(1)).toPromise();
    const response = await this.companyControllerService.getCompanyUsers(this.companyId).pipe(take(1)).toPromise();
    const membership = response?.data?.find(companyUser => companyUser.id === user?.id);
    this.canApprove = membership?.companyRole === CompanyRoleEnum.MANAGER
        || membership?.companyRole === CompanyRoleEnum.COMPANYADMIN;
  }

  private reload(): void {
    this.page$.next(this.page);
  }

  private get statusTypes() {
    const types = {};
    types[StatusEnum.RECORDED] = $localize`:@@advances.status.recorded:Recorded`;
    types[StatusEnum.CONFIRMED] = $localize`:@@advances.status.confirmed:Confirmed`;
    types[StatusEnum.REVERSED] = $localize`:@@advances.status.reversed:Reversed`;
    return types;
  }
}
