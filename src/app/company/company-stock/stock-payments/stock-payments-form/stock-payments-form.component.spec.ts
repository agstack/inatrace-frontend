import { CommonModule } from '@angular/common';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { Component, EventEmitter, Input, NO_ERRORS_SCHEMA, Output } from '@angular/core';
import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { FormsModule, ReactiveFormsModule, UntypedFormControl, UntypedFormGroup } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { By } from '@angular/platform-browser';
import { of } from 'rxjs';
import { ApiPayment } from '../../../../../api/model/apiPayment';
import { ApiStockOrder } from '../../../../../api/model/apiStockOrder';
import { ApiUserCustomer } from '../../../../../api/model/apiUserCustomer';
import { SelectedUserCompanyService } from '../../../../core/selected-user-company.service';
import { CurrencyCodesService } from '../../../../shared-services/currency-codes.service';
import { formatDateWithDotsAtHour, generateFormFromMetadata } from '../../../../../shared/utils';
import { ApiPaymentValidationScheme } from '../validation';
import { ModeEnum, StockPaymentsFormComponent } from './stock-payments-form.component';

@Component({
  selector: 'single-choice',
  template: '',
  standalone: false
})
class SingleChoiceStubComponent {
  @Input() formControlInput: any;
  @Input() codebookService: any;
  @Input() isInvalidChoice: any;
  @Input() label: any;
  @Input() readonly: any;
  @Output() onChange = new EventEmitter<any>();
}

describe('StockPaymentsFormComponent', () => {
  let fixture: ComponentFixture<StockPaymentsFormComponent>;
  let component: StockPaymentsFormComponent;
  let http: HttpTestingController;

  const paymentStatus = ApiPayment.PaymentStatusEnum;
  const purpose = ApiPayment.PaymentPurposeTypeEnum;
  const paymentType = ApiPayment.PaymentTypeEnum;
  const receiptType = ApiPayment.ReceiptDocumentTypeEnum;
  const preferredWay = ApiStockOrder.PreferredWayOfPaymentEnum;

  function stockOrder(overrides: Partial<ApiStockOrder> = {}): ApiStockOrder {
    return {
      productionDate: '2026-12-01',
      preferredWayOfPayment: preferredWay.CASH,
      currency: 'EUR',
      measureUnitType: { code: 'KG', label: 'kg' },
      ...overrides
    } as ApiStockOrder;
  }

  function paymentForm(values: any = {}, order: ApiStockOrder = stockOrder()): UntypedFormGroup {
    return generateFormFromMetadata(
      ApiPayment.formMetadata(),
      {
        paymentStatus: paymentStatus.UNCONFIRMED,
        paymentPurposeType: null,
        paymentType: null,
        receiptDocumentType: null,
        amount: null,
        amountPaidToTheCollector: null,
        stockOrder: order,
        ...values
      },
      ApiPaymentValidationScheme
    );
  }

  async function createComponent(options: {
    form?: UntypedFormGroup;
    order?: ApiStockOrder;
    mode?: ModeEnum;
    openBalance?: number;
    viewOnly?: boolean;
    collector?: ApiUserCustomer;
  } = {}): Promise<void> {
    const order = options.order ?? stockOrder();
    fixture = TestBed.createComponent(StockPaymentsFormComponent);
    component = fixture.componentInstance;
    component.paymentForm = options.form ?? paymentForm({}, order);
    component.orderReferenceForm = new UntypedFormControl(null);
    component.payableFromForm = new UntypedFormControl(null);
    component.searchCompaniesForm = new UntypedFormControl(null);
    component.searchCollectorsForm = new UntypedFormControl(options.collector ?? null);
    component.searchFarmersForm = new UntypedFormControl(null);
    component.stockOrder = order;
    // The template guards its body with `@if (companyId != null)`; seed it before
    // the first change detection, then ngOnInit confirms it from the selected company.
    component.companyId = 1;
    component.openBalance = options.openBalance ?? 0;
    component.purchased = 0;
    component.mode = options.mode ?? ModeEnum.PURCHASE;
    component.viewOnly = options.viewOnly ?? false;
    component.submitted = false;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      declarations: [StockPaymentsFormComponent, SingleChoiceStubComponent],
      imports: [CommonModule, FormsModule, ReactiveFormsModule, HttpClientTestingModule],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        { provide: ActivatedRoute, useValue: {} },
        { provide: CurrencyCodesService, useValue: {} },
        {
          provide: SelectedUserCompanyService,
          useValue: { selectedCompanyProfile$: of({ id: 1 }) }
        }
      ]
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  }));

  afterEach(() => {
    http.verify();
    fixture?.destroy();
  });

  function singleChoice(control: UntypedFormControl): SingleChoiceStubComponent {
    fixture.detectChanges();
    const choices = fixture.debugElement.queryAll(By.css('single-choice'));
    const debugElement = choices.find(element =>
      element.componentInstance && element.componentInstance.formControlInput === control);
    expect(debugElement)
      .withContext(`companyId=${component.companyId}, choices=${choices.length}`)
      .toBeDefined();
    return debugElement.componentInstance as SingleChoiceStubComponent;
  }

  it('defaults purchase payments to the first installment and requires the signed receipt', async () => {
    await createComponent();

    expect(component.companyId).toBe(1);
    expect(component.paymentForm.get('paymentPurposeType').value).toBe(purpose.FIRSTINSTALLMENT);
    expect(component.uploaderLabel).toBe(component.uploaderLabelRequiredStr);
    expect(component.paymentForm.get('receiptDocumentType').value).toBe(receiptType.RECEIPT);
    expect(component.paymentForm.get('receiptDocumentType').disabled).toBeTrue();
    expect(component.searchCompaniesForm.disabled).toBeTrue();
    expect(component.searchCollectorsForm.disabled).toBeTrue();
    expect(component.searchFarmersForm.disabled).toBeTrue();
    expect(component.paymentForm.get('productionDate').value).toBe('2026-12-01');
    expect(component.paymentForm.get('preferredWayOfPayment').value).toBe(preferredWay.CASH);
  });

  it('prepares CASH_VIA_COLLECTOR and requires the collector amount', async () => {
    await createComponent({
      order: stockOrder({ preferredWayOfPayment: preferredWay.CASHVIACOLLECTOR }),
      collector: { id: 7 } as ApiUserCustomer,
      openBalance: 25
    });

    const collectorAmount = component.paymentForm.get('amountPaidToTheCollector');
    expect(component.paymentForm.get('paymentType').value).toBe(paymentType.BANKTRANSFER);
    expect(collectorAmount.value).toBe(25);
    expect(collectorAmount.disabled).toBeFalse();
    expect(component.searchPreferredWayOfPayment.value).toBe(preferredWay.CASHVIACOLLECTOR);
    expect(component.searchPreferredWayOfPayment.disabled).toBeTrue();
    expect(component.paymentForm.get('receiptDocumentType').value).toBeNull();
    expect(component.uploaderLabel).toBe(component.labelDocumentRequiredStr);

    collectorAmount.setValue(null);
    expect(collectorAmount.hasError('required')).toBeTrue();
  });

  it('disables the collector amount and copies the open balance to amount for other payment ways', async () => {
    await createComponent({ openBalance: 30 });

    expect(component.paymentForm.get('amount').value).toBe(30);
    expect(component.paymentForm.get('amountPaidToTheCollector').value).toBe(0);
    expect(component.paymentForm.get('amountPaidToTheCollector').disabled).toBeTrue();
  });

  it('updates the recipient controls and the receipt type', async () => {
    await createComponent();

    const farmer = { id: 11 } as ApiUserCustomer;
    component.setFarmer(farmer);
    expect(component.paymentForm.get('recipientUserCustomer').value).toBe(farmer);
    expect(component.paymentForm.get('recipientUserCustomer').dirty).toBeTrue();

    component.setFarmer(null);
    expect(component.paymentForm.get('recipientUserCustomer').value).toBeNull();

    const collector = { id: 12 } as ApiUserCustomer;
    component.setCollector(collector);
    expect(component.paymentForm.get('representativeOfRecipientUserCustomer').value).toBe(collector);
    expect(component.paymentForm.get('receiptDocumentType').value).toBeNull();

    component.setCollector(null);
    expect(component.paymentForm.get('representativeOfRecipientUserCustomer').value).toBeNull();
    expect(component.paymentForm.get('receiptDocumentType').value).toBe(receiptType.RECEIPT);

    const companyPromise = component.setCompany({ company: { id: 1 } } as any);
    const request = http.expectOne(req => req.method === 'GET'
      && req.url.endsWith('/api/company/profile/1'));
    request.flush({ status: 'OK', data: { id: 1, name: 'Acme' } });
    await companyPromise;
    expect(component.paymentForm.get('recipientCompany').value).toEqual({ id: 1, name: 'Acme' });

    await component.setCompany(null);
    expect(component.paymentForm.get('recipientCompany').value).toBeNull();
  });

  it('updates the receipt type when the collector event changes', async () => {
    await createComponent();
    const collectorChoice = singleChoice(component.searchCollectorsForm);

    const collector = { id: 12 } as ApiUserCustomer;
    collectorChoice.onChange.emit(collector);
    expect(component.paymentForm.get('representativeOfRecipientUserCustomer').value).toBe(collector);
    expect(component.paymentForm.get('receiptDocumentType').value).toBeNull();

    collectorChoice.onChange.emit(null);
    expect(component.paymentForm.get('representativeOfRecipientUserCustomer').value).toBeNull();
    expect(component.paymentForm.get('receiptDocumentType').value).toBe(receiptType.RECEIPT);
  });

  it('updates the uploader label when the payment purpose event changes', async () => {
    await createComponent({ collector: { id: 7 } as ApiUserCustomer });
    const purposeChoice = singleChoice(component.paymentForm.get('paymentPurposeType') as UntypedFormControl);

    component.paymentForm.get('paymentPurposeType').setValue(purpose.FIRSTINSTALLMENT);
    purposeChoice.onChange.emit(purpose.FIRSTINSTALLMENT);
    expect(component.uploaderLabel).toBe(component.labelDocumentRequiredStr);

    component.paymentForm.get('paymentPurposeType').setValue(purpose.SECONDINSTALLMENT);
    purposeChoice.onChange.emit(purpose.SECONDINSTALLMENT);
    expect(component.uploaderLabel).toBe(component.labelDocumentStr);
  });

  it('enters view-only mode for a confirmed payment and formats the confirmation data', async () => {
    const confirmedAt = '2026-12-01T10:30:00';
    await createComponent({
      form: paymentForm({
        paymentStatus: paymentStatus.CONFIRMED,
        paymentConfirmedAtTime: confirmedAt,
        paymentConfirmedByUser: { name: 'Ana', surname: 'Silva' }
      })
    });

    expect(component.viewOnly).toBeTrue();
    expect(component.confirmedAt).toBe(formatDateWithDotsAtHour(confirmedAt));
    expect(component.confirmedByUser).toBe('Ana Silva');
    expect(component.paymentForm.get('paymentType').disabled).toBeTrue();
    expect(component.paymentForm.get('paymentPurposeType').disabled).toBeTrue();
    expect(component.paymentForm.get('formalCreationTime').disabled).toBeTrue();
    expect(component.paymentForm.get('receiptDocumentType').disabled).toBeTrue();
    expect(component.paymentForm.get('receiptDocument').disabled).toBeTrue();
    expect(component.paymentForm.get('currency').disabled).toBeTrue();
    expect(component.searchCompaniesForm.disabled).toBeTrue();
  });

  it('forces bank transfer in customer mode and keeps the receipt read-only', async () => {
    await createComponent({
      mode: ModeEnum.CUSTOMER,
      order: stockOrder({ preferredWayOfPayment: preferredWay.CASH })
    });

    expect(component.paymentForm.get('paymentType').value).toBe(paymentType.BANKTRANSFER);
    expect(component.readonlyPaymentType).toBeTrue();
    expect(component.paymentForm.get('receiptDocumentType').value).toBe(receiptType.RECEIPT);
    expect(component.paymentForm.get('receiptDocumentType').disabled).toBeTrue();
  });

  it('forces the receipt type in view-only customer mode', async () => {
    await createComponent({
      mode: ModeEnum.CUSTOMER,
      viewOnly: true,
      order: stockOrder({ preferredWayOfPayment: preferredWay.CASH })
    });

    expect(component.viewOnly).toBeTrue();
    expect(component.readonlyPaymentType).toBeTrue();
    expect(component.paymentForm.get('paymentType').value).toBe(paymentType.BANKTRANSFER);
    expect(component.paymentForm.get('receiptDocumentType').value).toBe(receiptType.RECEIPT);
    expect(component.paymentForm.get('receiptDocumentType').disabled).toBeTrue();
  });

  it('sums amount and collector amount, excluding the collector for CASH_VIA_COLLECTOR', async () => {
    await createComponent({ collector: { id: 7 } as ApiUserCustomer });
    const amount = component.paymentForm.get('amount');
    const collectorAmount = component.paymentForm.get('amountPaidToTheCollector');
    collectorAmount.enable();

    amount.setValue(10);
    expect(component.totalPaid).toBe(10);

    amount.setValue(null);
    collectorAmount.setValue(5);
    expect(component.totalPaid).toBe(5);

    amount.setValue(10);
    expect(component.totalPaid).toBe(15);

    component.searchPreferredWayOfPayment = new UntypedFormControl(preferredWay.CASHVIACOLLECTOR);
    expect(component.totalPaid).toBe(10);

    amount.setValue(null);
    collectorAmount.setValue(null);
    expect(component.totalPaid).toBe(0);
  });

  it('updates currency, labels and payment types while active and stops after destroy', async () => {
    await createComponent();

    component.paymentForm.get('stockOrder').setValue(stockOrder({ currency: 'USD', measureUnitType: { code: 'LB', label: 'lb' } }));
    expect(component.currency).toBe('USD');
    expect(component.unitLabel).toBe('lb');

    const initialPaymentTypes = component.paymentTypesCodebook;
    component.searchCollectorsForm.enable();
    component.searchCollectorsForm.setValue({ id: 12 } as ApiUserCustomer);
    const paymentTypesBeforeDestroy = component.paymentTypesCodebook;
    expect(paymentTypesBeforeDestroy).not.toBe(initialPaymentTypes);

    component.ngOnDestroy();

    component.paymentForm.get('stockOrder').setValue(stockOrder({ currency: 'GBP', measureUnitType: { code: 'OZ', label: 'oz' } }));
    expect(component.currency).toBe('USD');
    expect(component.unitLabel).toBe('lb');

    component.searchCollectorsForm.setValue({ id: 13 } as ApiUserCustomer);
    expect(component.paymentTypesCodebook).toBe(paymentTypesBeforeDestroy);
  });
});
