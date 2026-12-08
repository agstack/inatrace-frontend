import { of, throwError } from 'rxjs';
import { UntypedFormControl, UntypedFormGroup } from '@angular/forms';

import { StockPaymentsDetailComponent } from './stock-payments-detail.component';

describe('StockPaymentsDetailComponent (advance deduction save)', () => {
  function create(apiResult: any): StockPaymentsDetailComponent {
    const paymentControllerService = {
      createOrUpdatePayment: jasmine.createSpy('createOrUpdatePayment').and.returnValue(apiResult)
    };
    const location = jasmine.createSpyObj('Location', ['back']);
    const globalEventsManager = {
      showLoading: jasmine.createSpy('showLoading')
    };
    const toasterService = {
      error: jasmine.createSpy('error')
    };

    const component = new StockPaymentsDetailComponent(
        location,
        {} as any,
        globalEventsManager as any,
        {} as any,
        {} as any,
        paymentControllerService as any,
        toasterService as any,
        {} as any,
        {} as any
    );
    component.paymentForm = new UntypedFormGroup({
      recipientCompany: new UntypedFormControl(null),
      recipientUserCustomer: new UntypedFormControl({ id: 33 }),
      recipientType: new UntypedFormControl(null),
      formalCreationTime: new UntypedFormControl('2026-12-01'),
      amount: new UntypedFormControl(200),
      paymentType: new UntypedFormControl('OFFSETTING'),
      advancePaymentId: new UntypedFormControl(11),
      advanceAmount: new UntypedFormControl(200)
    });
    return component;
  }

  it('sends the advance fields with the payment and dismisses on success', async () => {
    const component = create(of({ status: 'OK', data: { id: 99 } }));

    await component.updatePayment();

    const request = (component as any).paymentControllerService.createOrUpdatePayment.calls.mostRecent().args[0];
    expect(request.advancePaymentId).toBe(11);
    expect(request.advanceAmount).toBe(200);
    expect((component as any).location.back).toHaveBeenCalled();
  });

  it('shows the backend message and keeps the form when the deduction is refused', async () => {
    const component = create(throwError({ error: { errorMessage: 'Only 100.00 is available from confirmed advances' } }));

    await component.updatePayment();

    expect((component as any).toasterService.error)
        .toHaveBeenCalledWith('Only 100.00 is available from confirmed advances');
    expect((component as any).location.back).not.toHaveBeenCalled();
  });
});
