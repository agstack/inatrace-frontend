import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { ApiAdvancePayment } from '../../api/model/apiAdvancePayment';
import { AdvancePaymentControllerService } from '../../api/api/advancePaymentController.service';
import { GeneralSifrantService } from './general-sifrant.service';
import { PagedSearchResults } from '../../interfaces/CodebookHelperService';

/** Confirmed advances with an open amount for one farmer, oldest first. */
export class FarmerOpenAdvancesService extends GeneralSifrantService<ApiAdvancePayment> {

  constructor(
    private advancePaymentControllerService: AdvancePaymentControllerService,
    private companyId: number,
    private farmerId: number
  ) {
    super();
  }

  identifier(el: ApiAdvancePayment) {
    return el.id;
  }

  textRepresentation(el: ApiAdvancePayment): string {
    return `${el.season} · ${el.openAmount ?? 0} ${el.currency} · ${el.advanceDate}`;
  }

  placeholder(): string {
    return $localize`:@@advanceDeduction.select.placeholder:Select an open advance`;
  }

  makeQuery(): Observable<PagedSearchResults<ApiAdvancePayment>> {
    return this.advancePaymentControllerService.listAdvancePaymentsByMap({
      id: this.companyId,
      farmerId: this.farmerId,
      status: 'CONFIRMED',
      limit: 1000,
      offset: 0,
      sortBy: 'advanceDate',
      sort: 'ASC'
    }).pipe(
      map(response => {
        const items = (response?.data?.items ?? []).filter(advance => (advance.openAmount ?? 0) > 0);
        return {
          results: items,
          offset: 0,
          limit: items.length,
          totalCount: items.length
        };
      })
    );
  }
}
