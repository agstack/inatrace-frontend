import { of } from 'rxjs';

import { AdvancesListComponent } from './advances-list.component';
import { AdvanceFormModalComponent } from '../advance-form-modal/advance-form-modal.component';
import { AdvanceDetailModalComponent } from '../advance-detail-modal/advance-detail-modal.component';
import { ApiAdvancePayment } from '../../../../api/model/apiAdvancePayment';

describe('AdvancesListComponent', () => {
  let authService: any;
  let selectedCompanyService: any;
  let companyController: any;
  let facilityController: any;
  let advanceApi: any;
  let globalEventManager: any;
  let modalService: any;

  function create(companyRole: string): AdvancesListComponent {
    authService = {
      userProfile$: of({ id: 7 })
    };
    selectedCompanyService = {
      selectedCompanyProfile$: of({ id: 5 })
    };
    companyController = {
      getCompanyUsers: jasmine.createSpy('getCompanyUsers').and.returnValue(of({
        status: 'OK',
        data: [{ id: 7, companyRole }]
      }))
    };
    facilityController = {};
    advanceApi = {
      listAdvancePaymentsByMap: jasmine.createSpy('listAdvancePaymentsByMap').and.returnValue(of({
        status: 'OK',
        data: { items: [], count: 0 }
      }))
    };
    globalEventManager = {
      showLoading: jasmine.createSpy('showLoading'),
      push: jasmine.createSpy('push'),
      openMessageModal: jasmine.createSpy('openMessageModal')
    };
    modalService = {
      open: jasmine.createSpy('open')
    };

    return new AdvancesListComponent(
        authService,
        selectedCompanyService,
        companyController,
        facilityController,
        advanceApi,
        globalEventManager,
        modalService
    );
  }

  it('shows approval actions only to managers and company admins', async () => {
    const manager = create('MANAGER');
    await manager.ngOnInit();
    expect(manager.canApprove).toBeTrue();

    const admin = create('COMPANY_ADMIN');
    await admin.ngOnInit();
    expect(admin.canApprove).toBeTrue();

    const bookkeeper = create('COMPANY_USER');
    await bookkeeper.ngOnInit();
    expect(bookkeeper.canApprove).toBeFalse();

    const accountant = create('ACCOUNTANT');
    await accountant.ngOnInit();
    expect(accountant.canApprove).toBeFalse();
  });

  it('resets the page when a filter or sorting changes', async () => {
    const component = create('MANAGER');
    await component.ngOnInit();
    component.page = 3;

    component.onFilterChange();
    expect(component.page).toBe(1);

    component.page = 2;
    component.changeSort({ key: 'amount', sortOrder: 'ASC' });
    expect(component.page).toBe(1);
    expect((component as any).sorting$.value).toEqual({ sortBy: 'amount', sort: 'ASC' });
  });

  it('opens the form for a new advance and reloads after a save', async () => {
    const component = create('MANAGER');
    await component.ngOnInit();
    const reload = spyOn(component as any, 'reload');
    modalService.open.and.returnValue({ result: Promise.resolve({ id: 9 }) });

    await component.newAdvance();

    expect(modalService.open).toHaveBeenCalledWith(
        AdvanceFormModalComponent,
        jasmine.objectContaining({ size: 'lg' }),
        jasmine.objectContaining({ companyId: 5, advance: null }));
    expect(reload).toHaveBeenCalled();
  });

  it('opens the detail with the approval capability and reloads when it closes', async () => {
    const component = create('MANAGER');
    await component.ngOnInit();
    const reload = spyOn(component as any, 'reload');
    modalService.open.and.returnValue({ result: Promise.resolve() });
    const advance = { id: 12 } as ApiAdvancePayment;

    await component.viewAdvance(advance);

    expect(modalService.open).toHaveBeenCalledWith(
        AdvanceDetailModalComponent,
        jasmine.objectContaining({ size: 'lg' }),
        jasmine.objectContaining({ advanceId: 12, canApprove: true }));
    expect(reload).toHaveBeenCalled();
  });
});
