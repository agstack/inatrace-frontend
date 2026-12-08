import { of } from 'rxjs';

import { AdvanceFormModalComponent } from './advance-form-modal.component';
import { ApiAdvancePayment } from '../../../../api/model/apiAdvancePayment';

describe('AdvanceFormModalComponent', () => {
  let activeModal: any;
  let advanceApi: any;
  let globalEventManager: any;

  function create(advance: ApiAdvancePayment | null): AdvanceFormModalComponent {
    activeModal = jasmine.createSpyObj('NgbActiveModal', ['close', 'dismiss']);
    advanceApi = {
      createOrUpdateAdvancePayment: jasmine.createSpy('createOrUpdateAdvancePayment')
          .and.returnValue(of({ status: 'OK', data: { id: 21 } }))
    };
    globalEventManager = { push: jasmine.createSpy('push') };

    const component = new AdvanceFormModalComponent(
        activeModal,
        advanceApi,
        globalEventManager
    );
    component.companyId = 5;
    component.farmersCodebook = {} as any;
    component.collectionPointCodebook = {} as any;
    component.advance = advance;
    component.ngOnInit();
    return component;
  }

  it('creates an advance with the paying company and nested farmer and collection point ids', async () => {
    const component = create(null);
    component.form.patchValue({
      farmer: { id: 33 },
      collectionPoint: { id: 44 },
      season: '2026/2027',
      amount: 1000,
      currency: 'ngn',
      advanceDate: '2026-11-30',
      receiptNumber: 'R-1'
    });

    await component.save();

    const request = advanceApi.createOrUpdateAdvancePayment.calls.mostRecent().args[0];
    expect(request.payingCompany.id).toBe(5);
    expect(request.farmer.id).toBe(33);
    expect(request.collectionPoint.id).toBe(44);
    expect(request.season).toBe('2026/2027');
    expect(request.currency).toBe('NGN');
    expect(request.amount).toBe(1000);
    expect(activeModal.close).toHaveBeenCalledWith({ id: 21 });
  });

  it('keeps farmer and season immutable when editing an existing advance', async () => {
    const component = create({
      id: 21,
      farmer: { id: 33 },
      collectionPoint: { id: 44 },
      season: '2026/2027',
      amount: 1000,
      currency: 'NGN',
      advanceDate: '2026-11-30',
      paymentMethod: ApiAdvancePayment.PaymentMethodEnum.CASH
    } as ApiAdvancePayment);

    expect(component.form.get('farmer').disabled).toBeTrue();
    expect(component.form.get('season').disabled).toBeTrue();

    component.form.patchValue({ amount: 1200 });
    await component.save();

    const request = advanceApi.createOrUpdateAdvancePayment.calls.mostRecent().args[0];
    expect(request.id).toBe(21);
    expect(request.farmer.id).toBe(33);
    expect(request.season).toBe('2026/2027');
    expect(request.amount).toBe(1200);
  });

  it('does not submit an invalid form', async () => {
    const component = create(null);

    await component.save();

    expect(advanceApi.createOrUpdateAdvancePayment).not.toHaveBeenCalled();
  });
});
