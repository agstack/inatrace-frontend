import { of } from 'rxjs';

import { AdvanceDetailModalComponent } from './advance-detail-modal.component';
import { ApiAdvanceAdjustment } from '../../../../api/model/apiAdvanceAdjustment';
import { ApiAdvancePayment } from '../../../../api/model/apiAdvancePayment';

describe('AdvanceDetailModalComponent', () => {
  let activeModal: any;
  let advanceApi: any;
  let modalService: any;
  let globalEventManager: any;

  function advance(overrides: Partial<ApiAdvancePayment> = {}): ApiAdvancePayment {
    return {
      id: 12,
      amount: 1000,
      currency: 'NGN',
      openAmount: 1000,
      status: ApiAdvancePayment.StatusEnum.RECORDED,
      receiptDocument: { id: 3, storageKey: 'receipt-key', name: 'receipt.pdf' },
      adjustments: [],
      ...overrides
    } as ApiAdvancePayment;
  }

  function create(data: ApiAdvancePayment): AdvanceDetailModalComponent {
    activeModal = jasmine.createSpyObj('NgbActiveModal', ['close', 'dismiss']);
    advanceApi = {
      getAdvancePayment: jasmine.createSpy('getAdvancePayment').and.returnValue(of({ status: 'OK', data })),
      confirmAdvancePayment: jasmine.createSpy('confirmAdvancePayment').and.returnValue(of({
        status: 'OK',
        data: advance({ status: ApiAdvancePayment.StatusEnum.CONFIRMED })
      })),
      confirmAdjustment: jasmine.createSpy('confirmAdjustment').and.returnValue(of({ status: 'OK' }))
    };
    modalService = { open: jasmine.createSpy('open') };
    globalEventManager = {
      push: jasmine.createSpy('push'),
      openMessageModal: jasmine.createSpy('openMessageModal').and.returnValue(Promise.resolve('ok'))
    };

    const component = new AdvanceDetailModalComponent(
        activeModal,
        advanceApi,
        modalService,
        globalEventManager
    );
    component.advanceId = data.id;
    component.canApprove = true;
    return component;
  }

  it('requires a receipt before confirming', async () => {
    const component = create(advance({ receiptDocument: null }));
    await component.ngOnInit();

    await component.confirmAdvance();

    expect(globalEventManager.openMessageModal).toHaveBeenCalled();
    expect(advanceApi.confirmAdvancePayment).not.toHaveBeenCalled();
  });

  it('confirms an advance with a receipt and keeps the returned state', async () => {
    const component = create(advance());
    await component.ngOnInit();

    await component.confirmAdvance();

    expect(advanceApi.confirmAdvancePayment).toHaveBeenCalledWith(12);
    expect(component.advance.status).toBe(ApiAdvancePayment.StatusEnum.CONFIRMED);
  });

  it('approves a recorded adjustment and reloads the detail', async () => {
    const pending = {
      id: 55,
      type: ApiAdvanceAdjustment.TypeEnum.CORRECTION,
      status: ApiAdvanceAdjustment.StatusEnum.RECORDED,
      amount: -100
    } as ApiAdvanceAdjustment;
    const component = create(advance({ adjustments: [pending] }));
    await component.ngOnInit();

    await component.approveAdjustment(pending);

    expect(advanceApi.confirmAdjustment).toHaveBeenCalledWith(55);
    expect(advanceApi.getAdvancePayment).toHaveBeenCalledTimes(2);
  });

  it('detects a reversal that is still waiting for approval', async () => {
    const component = create(advance({
      adjustments: [{
        id: 56,
        type: ApiAdvanceAdjustment.TypeEnum.ADVANCEREVERSAL,
        status: ApiAdvanceAdjustment.StatusEnum.RECORDED
      } as ApiAdvanceAdjustment]
    }));
    await component.ngOnInit();

    expect(component.hasPendingReversal).toBeTrue();
  });
});
