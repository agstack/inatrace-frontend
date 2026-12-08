import { ChangeDetectionStrategy, Component, Input, OnInit } from '@angular/core';
import { UntypedFormControl, UntypedFormGroup, Validators } from '@angular/forms';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { take } from 'rxjs/operators';
import { AdvancePaymentControllerService } from '../../../../api/api/advancePaymentController.service';
import { ApiAdvancePayment } from '../../../../api/model/apiAdvancePayment';
import { GlobalEventManagerService } from '../../../core/global-event-manager.service';
import { EnumSifrant } from '../../../shared-services/enum-sifrant';
import { CompanyUserCustomersByRoleService } from '../../../shared-services/company-user-customers-by-role.service';
import { CompanyCollectingFacilitiesService } from '../../../shared-services/company-collecting-facilities.service';
import PaymentMethodEnum = ApiAdvancePayment.PaymentMethodEnum;

@Component({
  selector: 'app-advance-form-modal',
  templateUrl: './advance-form-modal.component.html',
  styleUrls: ['./advance-form-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class AdvanceFormModalComponent implements OnInit {

  @Input() companyId: number;
  @Input() farmersCodebook: CompanyUserCustomersByRoleService;
  @Input() collectionPointCodebook: CompanyCollectingFacilitiesService;
  @Input() advance: ApiAdvancePayment;

  form: UntypedFormGroup;
  submitted = false;
  saving = false;
  isEdit = false;

  paymentMethodCodebook = EnumSifrant.fromObject(this.paymentMethods);

  constructor(
      public activeModal: NgbActiveModal,
      private advancePaymentControllerService: AdvancePaymentControllerService,
      private globalEventManager: GlobalEventManagerService
  ) {
  }

  ngOnInit(): void {
    this.isEdit = !!this.advance?.id;
    this.form = new UntypedFormGroup({
      farmer: new UntypedFormControl(this.advance?.farmer ?? null, Validators.required),
      collectionPoint: new UntypedFormControl(this.advance?.collectionPoint ?? null, Validators.required),
      season: new UntypedFormControl(this.advance?.season ?? this.currentSeason(), [
        Validators.required,
        Validators.pattern(/^\d{4}(\/\d{4})?$/)
      ]),
      paymentMethod: new UntypedFormControl(this.advance?.paymentMethod ?? PaymentMethodEnum.CASH, Validators.required),
      amount: new UntypedFormControl(this.advance?.amount ?? null, [
        Validators.required,
        Validators.min(0.01)
      ]),
      currency: new UntypedFormControl(this.advance?.currency ?? 'NGN', [
        Validators.required,
        Validators.pattern(/^[A-Za-z]{3}$/)
      ]),
      advanceDate: new UntypedFormControl(this.advance?.advanceDate ?? this.today(), Validators.required),
      receiptNumber: new UntypedFormControl(this.advance?.receiptNumber ?? null),
      receiptDocument: new UntypedFormControl(this.advance?.receiptDocument ?? null)
    });

    if (this.isEdit) {
      this.form.get('farmer').disable();
      this.form.get('season').disable();
    }
  }

  async save(): Promise<void> {
    this.submitted = true;
    if (this.form.invalid || this.saving) {
      return;
    }

    this.saving = true;
    const value = this.form.getRawValue();
    const request: ApiAdvancePayment = {
      id: this.advance?.id,
      payingCompany: { id: this.companyId },
      farmer: { id: value.farmer?.id },
      collectionPoint: { id: value.collectionPoint?.id },
      season: value.season,
      paymentMethod: value.paymentMethod as PaymentMethodEnum,
      amount: Number(value.amount),
      currency: String(value.currency).trim().toUpperCase(),
      advanceDate: value.advanceDate,
      receiptNumber: value.receiptNumber,
      receiptDocument: value.receiptDocument
    };

    try {
      const response = await this.advancePaymentControllerService
          .createOrUpdateAdvancePayment(request)
          .pipe(take(1))
          .toPromise();
      if (response?.status === 'OK') {
        this.activeModal.close(response.data);
        return;
      }
      this.reportError();
    } catch {
      this.reportError();
    } finally {
      this.saving = false;
    }
  }

  cancel(): void {
    this.activeModal.close();
  }

  private reportError(): void {
    this.globalEventManager.push({
      action: 'error',
      notificationType: 'error',
      title: $localize`:@@advances.form.error.title:Something went wrong`,
      message: $localize`:@@advances.form.error.message:The advance could not be saved. Please check the values and try again.`
    });
  }

  private currentSeason(): string {
    const year = new Date().getFullYear();
    return `${year}/${year + 1}`;
  }

  private today(): string {
    const today = new Date();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    return `${today.getFullYear()}-${month}-${day}`;
  }

  private get paymentMethods() {
    const methods = {};
    methods[PaymentMethodEnum.CASH] = $localize`:@@advances.paymentMethod.cash:Cash`;
    methods[PaymentMethodEnum.CASHVIACOLLECTOR] = $localize`:@@advances.paymentMethod.cashViaCollector:Cash via collector`;
    methods[PaymentMethodEnum.BANKTRANSFER] = $localize`:@@advances.paymentMethod.bankTransfer:Bank transfer`;
    methods[PaymentMethodEnum.CHEQUE] = $localize`:@@advances.paymentMethod.cheque:Cheque`;
    return methods;
  }
}
