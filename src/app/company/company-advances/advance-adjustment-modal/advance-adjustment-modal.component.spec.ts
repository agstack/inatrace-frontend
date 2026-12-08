import { of } from 'rxjs';

import { AdvanceAdjustmentModalComponent } from './advance-adjustment-modal.component';
import { ApiAdvanceAdjustment } from '../../../../api/model/apiAdvanceAdjustment';
import { ApiAdvancePayment } from '../../../../api/model/apiAdvancePayment';

describe('AdvanceAdjustmentModalComponent', () => {
  let activeModal: any;
  let advanceApi: any;
  let globalEventManager: any;

  function create(): AdvanceAdjustmentModalComponent {
    activeModal = jasmine.createSpyObj('NgbActiveModal', ['close', 'dismiss']);
    advanceApi = {
      createAdjustment: jasmine.createSpy('createAdjustment').and.returnValue(of({ status: 'OK', data: { id: 77 } }))
    };
    globalEventManager = { push: jasmine.createSpy('push') };

    const component = new AdvanceAdjustmentModalComponent(activeModal, advanceApi, globalEventManager);
    component.advance = {
      id: 12,
      openAmount: 1000,
      currency: 'NGN'
    } as ApiAdvancePayment;
    component.ngOnInit();
    return component;
  }

  it('fills a reversal with the negative open amount and disables the amount', () => {
    const component = create();

    component.form.get('type').setValue(ApiAdvanceAdjustment.TypeEnum.ADVANCEREVERSAL);
    component.onTypeChange(ApiAdvanceAdjustment.TypeEnum.ADVANCEREVERSAL);

    expect(component.form.get('amount').value).toBe(-1000);
    expect(component.form.get('amount').disabled).toBeTrue();
    expect(component.isReversal).toBeTrue();
  });

  it('records a correction with a signed amount and reason', async () => {
    const component = create();
    component.form.patchValue({
      type: ApiAdvanceAdjustment.TypeEnum.CORRECTION,
      amount: -100,
      reason: 'Receipt correction'
    });

    await component.save();

    expect(advanceApi.createAdjustment).toHaveBeenCalledWith(12, jasmine.objectContaining({
      type: ApiAdvanceAdjustment.TypeEnum.CORRECTION,
      amount: -100,
      reason: 'Receipt correction'
    }));
    expect(activeModal.close).toHaveBeenCalled();
  });

  it('does not record a zero correction', async () => {
    const component = create();
    component.form.patchValue({
      type: ApiAdvanceAdjustment.TypeEnum.CORRECTION,
      amount: 0,
      reason: 'No change'
    });

    await component.save();

    expect(advanceApi.createAdjustment).not.toHaveBeenCalled();
  });
});
