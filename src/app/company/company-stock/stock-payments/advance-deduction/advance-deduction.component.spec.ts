import { of } from 'rxjs';
import { UntypedFormControl, UntypedFormGroup } from '@angular/forms';

import { AdvanceDeductionComponent } from './advance-deduction.component';
import { ApiAdvanceAllocation } from '../../../../../api/model/apiAdvanceAllocation';
import { ApiAdvancePayment } from '../../../../../api/model/apiAdvancePayment';

describe('AdvanceDeductionComponent', () => {
  let advanceApi: any;
  let allocationApi: any;
  let authService: any;
  let companyController: any;
  let globalEventManager: any;

  function advance(id: number, season: string, openAmount: number): ApiAdvancePayment {
    return {
      id,
      season,
      openAmount,
      amount: openAmount,
      currency: 'NGN',
      advanceDate: '2026-11-01'
    } as ApiAdvancePayment;
  }

  function paymentForm(amount = 1000): UntypedFormGroup {
    return new UntypedFormGroup({
      paymentType: new UntypedFormControl(null),
      amount: new UntypedFormControl(amount),
      advancePaymentId: new UntypedFormControl(null),
      advanceAmount: new UntypedFormControl(null)
    });
  }

  function create(form: UntypedFormGroup, readOnly = false): AdvanceDeductionComponent {
    advanceApi = {
      listAdvancePaymentsByMap: jasmine.createSpy('listAdvancePaymentsByMap').and.returnValue(of({
        status: 'OK',
        data: { items: [advance(1, '2025/2026', 300), advance(2, '2026/2027', 500)], count: 2 }
      }))
    };
    allocationApi = {
      listAdvanceAllocationsByMap: jasmine.createSpy('listAdvanceAllocationsByMap').and.returnValue(of({
        status: 'OK',
        data: {
          items: [{
            id: 77,
            paymentId: 9,
            amount: 200,
            currency: 'NGN',
            status: ApiAdvanceAllocation.StatusEnum.RECORDED
          } as ApiAdvanceAllocation],
          count: 1
        }
      })),
      confirmAllocation: jasmine.createSpy('confirmAllocation').and.returnValue(of({ status: 'OK' }))
    };
    authService = {
      userProfile$: of({ id: 7 })
    };
    companyController = {
      getCompanyUsers: jasmine.createSpy('getCompanyUsers').and.returnValue(of({
        status: 'OK',
        data: [{ id: 7, companyRole: 'MANAGER' }]
      }))
    };
    globalEventManager = {
      push: jasmine.createSpy('push')
    };

    const component = new AdvanceDeductionComponent(
        advanceApi, allocationApi, authService, companyController, globalEventManager);
    component.companyId = 5;
    component.farmerId = 33;
    component.stockOrderId = 44;
    component.payable = 1000;
    component.currency = 'NGN';
    component.paymentForm = form;
    component.paymentId = 9;
    component.readOnly = readOnly;
    return component;
  }

  it('suggests the oldest advance, an OFFSETTING payment and the capped amount', async () => {
    const form = paymentForm();
    const component = create(form);

    await component.ngOnInit();

    expect(form.get('paymentType').value).toBe('OFFSETTING');
    expect(form.get('advancePaymentId').value).toBe(1);
    expect(form.get('advanceAmount').value).toBe(300);
    expect(form.get('amount').value).toBe(300);
    expect(component.maxDeduction).toBe(300);
  });

  it('recalculates the maximum when another advance is selected', async () => {
    const form = paymentForm();
    const component = create(form);
    await component.ngOnInit();

    component.onAdvanceChange(advance(2, '2026/2027', 500));

    expect(component.maxDeduction).toBe(500);
    expect(form.get('advancePaymentId').value).toBe(2);
    expect(form.get('advanceAmount').value).toBe(500);
    expect(form.get('amount').value).toBe(500);
  });

  it('caps the shared payment amount and keeps the advance amount in sync', async () => {
    const form = paymentForm();
    const component = create(form);
    await component.ngOnInit();

    form.get('amount').setValue(999);

    expect(form.get('amount').value).toBe(300);
    expect(form.get('advanceAmount').value).toBe(300);
    expect(component.limitMessage).toContain('300');
  });

  it('clears the advance fields when no deduction is chosen', async () => {
    const form = paymentForm();
    const component = create(form);
    await component.ngOnInit();

    component.clearDeduction();

    expect(component.noDeduction).toBeTrue();
    expect(form.get('advancePaymentId').value).toBeNull();
    expect(form.get('advanceAmount').value).toBeNull();
    expect(form.get('amount').value).toBe(300);
  });

  it('clears and restores the deduction when the payment type changes', async () => {
    const form = paymentForm();
    const component = create(form);
    await component.ngOnInit();

    form.get('paymentType').setValue('CASH');
    expect(form.get('advancePaymentId').value).toBeNull();

    form.get('paymentType').setValue('OFFSETTING');
    expect(form.get('advancePaymentId').value).toBe(1);
    expect(form.get('advanceAmount').value).toBe(300);
  });

  it('shows the allocation history for an existing payment', async () => {
    const form = paymentForm();
    const component = create(form, true);

    await component.ngOnInit();

    expect(advanceApi.listAdvancePaymentsByMap).not.toHaveBeenCalled();
    expect(component.allocations.length).toBe(1);
    expect(component.allocations[0].status).toBe(ApiAdvanceAllocation.StatusEnum.RECORDED);
    expect(component.canApprove).toBeTrue();
  });

  it('confirms a recorded deduction from the payment detail', async () => {
    const form = paymentForm();
    const component = create(form, true);
    await component.ngOnInit();
    const allocation = component.allocations[0];

    await component.confirmAllocation(allocation);

    expect(allocationApi.confirmAllocation).toHaveBeenCalledWith(77);
    expect(allocationApi.listAdvanceAllocationsByMap).toHaveBeenCalledTimes(2);
  });
});
