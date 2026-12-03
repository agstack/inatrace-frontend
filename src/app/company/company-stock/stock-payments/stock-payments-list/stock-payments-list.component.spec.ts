import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { of, throwError } from 'rxjs';

import { StockPaymentsListComponent } from './stock-payments-list.component';
import { FormatWayOfPaymentPipe } from '../../../../components/pipes/format-way-of-payment.pipe';
import { ActivatedRoute, Router } from '@angular/router';
import { GlobalEventManagerService } from 'src/app/core/global-event-manager.service';
import { AuthService } from 'src/app/core/auth.service';
import { PaymentControllerService } from '../../../../../api/api/paymentController.service';
import { ApiPayment } from '../../../../../api/model/apiPayment';
import { ApiPaginatedResponseApiPayment } from '../../../../../api/model/apiPaginatedResponseApiPayment';

describe('StockPaymentsListComponent', () => {
  let fixture: ComponentFixture<StockPaymentsListComponent>;
  let component: StockPaymentsListComponent;
  let api: jasmine.SpyObj<PaymentControllerService>;
  let globalEventManager: any;

  const UNCONFIRMED = ApiPayment.PaymentStatusEnum.UNCONFIRMED;
  const CONFIRMED = ApiPayment.PaymentStatusEnum.CONFIRMED;

  function payment(overrides: Partial<ApiPayment> = {}): ApiPayment {
    return { id: 7, amount: 10, currency: 'EUR', paymentStatus: UNCONFIRMED, ...overrides } as ApiPayment;
  }

  function response(payments: ApiPayment[]): ApiPaginatedResponseApiPayment {
    return { status: 'OK' as any, data: { items: payments, count: payments.length } };
  }

  beforeEach(waitForAsync(() => {
    api = jasmine.createSpyObj<PaymentControllerService>('PaymentControllerService',
        ['listPaymentsByCompanyByMap', 'createOrUpdatePayment']);
    api.createOrUpdatePayment.and.returnValue(of({ status: 'OK' } as any));
    globalEventManager = {
      openMessageModal: jasmine.createSpy('openMessageModal').and.returnValue(Promise.resolve('ok')),
      push: jasmine.createSpy('push'),
      showLoading: jasmine.createSpy('showLoading')
    };

    TestBed.configureTestingModule({
      declarations: [StockPaymentsListComponent, FormatWayOfPaymentPipe],
      imports: [CommonModule],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        { provide: ActivatedRoute, useValue: {} },
        { provide: Router, useValue: { navigate: jasmine.createSpy('navigate') } },
        { provide: GlobalEventManagerService, useValue: globalEventManager },
        { provide: AuthService, useValue: {} },
        { provide: PaymentControllerService, useValue: api }
      ]
    }).compileComponents();
  }));

  function create(options: { readOnly?: boolean, paymentStatus?: ApiPayment.PaymentStatusEnum } = {}): ApiPayment {
    const row = payment({ paymentStatus: options.paymentStatus || UNCONFIRMED });
    api.listPaymentsByCompanyByMap.and.returnValue(of(response([row])) as any);
    fixture = TestBed.createComponent(StockPaymentsListComponent);
    component = fixture.componentInstance;
    component.readOnly = options.readOnly === true;
    fixture.detectChanges();
    return row;
  }

  function confirmLinks(): HTMLAnchorElement[] {
    const links = Array.from(fixture.nativeElement.querySelectorAll('a.company-action')) as HTMLAnchorElement[];
    return links.filter(link => link.textContent.trim() === 'Confirm');
  }

  async function renderWith(rows: ApiPayment[]): Promise<void> {
    api.listPaymentsByCompanyByMap.and.returnValue(of(response(rows)) as any);
    fixture = TestBed.createComponent(StockPaymentsListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function totalRows(): string[] {
    return Array.from(fixture.nativeElement.querySelectorAll('.aggregated-orders-table tbody tr'))
      .map((row: any) => row.textContent.replace(/\s+/g, ' ').trim());
  }

  it('renders the recorded payment type rather than the delivery preference', () => {
    const rows = [
      payment({ id: 1, paymentType: 'OFFSETTING' as any, preferredWayOfPayment: 'CASH' as any }),
      payment({ id: 2, paymentType: 'CASH' as any }),
      payment({ id: 3, paymentType: 'BANK_TRANSFER' as any }),
      payment({ id: 4, paymentType: null, preferredWayOfPayment: 'CASH' as any })
    ];
    api.listPaymentsByCompanyByMap.and.returnValue(of(response(rows)) as any);
    fixture = TestBed.createComponent(StockPaymentsListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    const cells = Array.from(fixture.nativeElement.querySelectorAll('td[data-label="Way of payment"]')) as HTMLElement[];
    expect(cells.map(cell => cell.textContent.trim())).toEqual(['Offsetting', 'Cash', 'Bank transfer', '-']);
  });

  it('sends the selected payment type instead of the delivery preference', () => {
    create();
    component.wayOfPaymentPing$.next('OFFSETTING');
    const params = api.listPaymentsByCompanyByMap.calls.mostRecent().args[0] as any;
    expect(params.paymentType).toBe('OFFSETTING');
    expect(params.preferredWayOfPayment).toBeUndefined();
  });

  it('offers Confirm for an unconfirmed payment on an editable list', () => {
    create();
    expect(confirmLinks().length).toBe(1);
  });

  it('does not offer Confirm on a read-only list', () => {
    create({ readOnly: true });
    expect(confirmLinks().length).toBe(0);
  });

  it('does not offer Confirm for a payment that is already confirmed', () => {
    create({ paymentStatus: CONFIRMED });
    expect(confirmLinks().length).toBe(0);
  });

  it('wires the row action to confirmPayment', () => {
    create();
    const confirm = spyOn(component, 'confirmPayment');
    confirmLinks()[0].click();
    expect(confirm).toHaveBeenCalledWith(jasmine.objectContaining({ id: 7 }));
  });

  it('does nothing when the confirmation is cancelled', async () => {
    create();
    globalEventManager.openMessageModal.and.returnValue(Promise.resolve('cancel'));

    await component.confirmPayment(component.currentData[0]);

    expect(api.createOrUpdatePayment).not.toHaveBeenCalled();
  });

  it('sends a copy with CONFIRMED and leaves the row untouched', async () => {
    const row = create();
    spyOn(component, 'reloadPage');

    await component.confirmPayment(row);

    expect(api.createOrUpdatePayment).toHaveBeenCalledTimes(1);
    const sent = api.createOrUpdatePayment.calls.mostRecent().args[0];
    expect(sent).not.toBe(row);
    expect(sent.paymentStatus).toBe(CONFIRMED);
    expect(row.paymentStatus).toBe(UNCONFIRMED);
    expect(component.reloadPage).toHaveBeenCalledTimes(1);
  });

  it('keeps the payment unconfirmed and reports when the backend refuses', async () => {
    const row = create();
    api.createOrUpdatePayment.and.returnValue(of({ status: 'ERROR' } as any));
    spyOn(component, 'reloadPage');

    await component.confirmPayment(row);

    expect(row.paymentStatus).toBe(UNCONFIRMED);
    expect(component.reloadPage).not.toHaveBeenCalled();
    expect(globalEventManager.push).toHaveBeenCalledWith(jasmine.objectContaining({ notificationType: 'error' }));
  });

  it('keeps the payment unconfirmed and reports when the request fails', async () => {
    const row = create();
    api.createOrUpdatePayment.and.returnValue(throwError(new Error('403')));
    spyOn(component, 'reloadPage');

    await component.confirmPayment(row);

    expect(row.paymentStatus).toBe(UNCONFIRMED);
    expect(component.reloadPage).not.toHaveBeenCalled();
    expect(globalEventManager.push).toHaveBeenCalledWith(jasmine.objectContaining({ notificationType: 'error' }));
  });

  it('sends a double click once', async () => {
    const row = create();

    await Promise.all([component.confirmPayment(row), component.confirmPayment(row)]);

    expect(api.createOrUpdatePayment).toHaveBeenCalledTimes(1);
  });

  it('groups the page total by payment currency instead of adding currencies together', async () => {
    await renderWith([
      payment({ id: 1, amount: 100, currency: 'EUR' }),
      payment({ id: 2, amount: 30, currency: 'USD' })
    ]);

    expect(component.aggregatedTotals).toEqual([
      { currency: 'EUR', total: 100 },
      { currency: 'USD', total: 30 }
    ]);
    expect(totalRows()).toEqual(['100 EUR', '30 USD']);
  });

  it('adds amounts that share a currency', async () => {
    await renderWith([
      payment({ id: 1, amount: 100, currency: 'EUR' }),
      payment({ id: 2, amount: 50, currency: 'EUR' })
    ]);

    expect(component.aggregatedTotals).toEqual([{ currency: 'EUR', total: 150 }]);
    expect(totalRows()).toEqual(['150 EUR']);
  });

  it('keeps a payment without a currency in its own group', async () => {
    await renderWith([
      payment({ id: 1, amount: 20, currency: null as any }),
      payment({ id: 2, amount: 10, currency: 'EUR' })
    ]);

    expect(component.aggregatedTotals).toEqual([
      { currency: null, total: 20 },
      { currency: 'EUR', total: 10 }
    ]);
    expect(totalRows().length).toBe(2);
    expect(totalRows()[0]).toContain('20');
    expect(totalRows()[0]).toContain(component.unknownCurrencyLabel);
  });

  it('ignores missing or invalid amounts in the total', async () => {
    await renderWith([
      payment({ id: 1, amount: null as any, currency: 'EUR' }),
      payment({ id: 2, amount: NaN, currency: 'USD' }),
      payment({ id: 3, amount: 10, currency: 'EUR' })
    ]);

    expect(component.aggregatedTotals).toEqual([{ currency: 'EUR', total: 10 }]);
  });

  it('hides the total section when the page has no payments', async () => {
    await renderWith([]);

    expect(component.aggregatedTotals).toEqual([]);
    expect(fixture.nativeElement.querySelector('.aggregated-orders-table')).toBeNull();
  });

  it('recalculates the total from the items of the selected page', async () => {
    api.listPaymentsByCompanyByMap.and.returnValues(
      of(response([payment({ id: 1, amount: 10, currency: 'EUR' })])) as any,
      of(response([payment({ id: 2, amount: 20, currency: 'USD' })])) as any
    );
    fixture = TestBed.createComponent(StockPaymentsListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(component.aggregatedTotals).toEqual([{ currency: 'EUR', total: 10 }]);

    component.onPageChange(2);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.aggregatedTotals).toEqual([{ currency: 'USD', total: 20 }]);
    expect(totalRows()).toEqual(['20 USD']);
  });
});
