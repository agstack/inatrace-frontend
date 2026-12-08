import { ChangeDetectionStrategy, Component, Input, OnInit } from '@angular/core';
import { UntypedFormControl, UntypedFormGroup, Validators } from '@angular/forms';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { take } from 'rxjs/operators';
import { AdvancePaymentControllerService } from '../../../../api/api/advancePaymentController.service';
import { ApiAdvanceAdjustment } from '../../../../api/model/apiAdvanceAdjustment';
import { ApiAdvancePayment } from '../../../../api/model/apiAdvancePayment';
import { GlobalEventManagerService } from '../../../core/global-event-manager.service';
import { EnumSifrant } from '../../../shared-services/enum-sifrant';
import AdjustmentTypeEnum = ApiAdvanceAdjustment.TypeEnum;

@Component({
  selector: 'app-advance-adjustment-modal',
  templateUrl: './advance-adjustment-modal.component.html',
  styleUrls: ['./advance-adjustment-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class AdvanceAdjustmentModalComponent implements OnInit {

  @Input() advance: ApiAdvancePayment;

  form: UntypedFormGroup;
  submitted = false;
  saving = false;

  typeCodebook = EnumSifrant.fromObject(this.adjustmentTypes);

  constructor(
      public activeModal: NgbActiveModal,
      private advancePaymentControllerService: AdvancePaymentControllerService,
      private globalEventManager: GlobalEventManagerService
  ) {
  }

  ngOnInit(): void {
    this.form = new UntypedFormGroup({
      type: new UntypedFormControl(AdjustmentTypeEnum.CORRECTION, Validators.required),
      amount: new UntypedFormControl(null, [Validators.required]),
      reason: new UntypedFormControl(null, [Validators.required, Validators.maxLength(500)])
    });
    this.onTypeChange(AdjustmentTypeEnum.CORRECTION);
  }

  onTypeChange(type: string): void {
    const amount = this.form.get('amount');
    if (type === AdjustmentTypeEnum.ADVANCEREVERSAL) {
      amount.setValue(-Math.abs(this.advance?.openAmount ?? 0));
      amount.disable();
    } else {
      amount.enable();
      if (amount.value === null || amount.value === 0) {
        amount.setValue(null);
      }
    }
  }

  async save(): Promise<void> {
    this.submitted = true;
    if (this.form.invalid || this.saving) {
      return;
    }

    const value = this.form.getRawValue();
    if (Number(value.amount) === 0) {
      return;
    }

    this.saving = true;
    const request: ApiAdvanceAdjustment = {
      type: value.type as AdjustmentTypeEnum,
      amount: Number(value.amount),
      reason: String(value.reason).trim()
    };

    try {
      const response = await this.advancePaymentControllerService
          .createAdjustment(this.advance.id, request)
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

  get isReversal(): boolean {
    return this.form?.get('type').value === AdjustmentTypeEnum.ADVANCEREVERSAL;
  }

  private reportError(): void {
    this.globalEventManager.push({
      action: 'error',
      notificationType: 'error',
      title: $localize`:@@advances.adjustment.error.title:Something went wrong`,
      message: $localize`:@@advances.adjustment.error.message:The correction could not be recorded. Please check the values and try again.`
    });
  }

  private get adjustmentTypes() {
    const types = {};
    types[AdjustmentTypeEnum.CORRECTION] = $localize`:@@advances.adjustment.type.correction:Correction`;
    types[AdjustmentTypeEnum.ADVANCEREVERSAL] = $localize`:@@advances.adjustment.type.advanceReversal:Advance reversal`;
    return types;
  }
}
