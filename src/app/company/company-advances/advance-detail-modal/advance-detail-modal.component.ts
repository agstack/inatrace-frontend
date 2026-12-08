import { ChangeDetectionStrategy, Component, Input, OnInit } from '@angular/core';
import { NgbActiveModal } from '@ng-bootstrap/ng-bootstrap';
import { take } from 'rxjs/operators';
import { AdvancePaymentControllerService } from '../../../../api/api/advancePaymentController.service';
import { ApiAdvanceAdjustment } from '../../../../api/model/apiAdvanceAdjustment';
import { ApiAdvancePayment } from '../../../../api/model/apiAdvancePayment';
import { GlobalEventManagerService } from '../../../core/global-event-manager.service';
import { NgbModalImproved } from '../../../core/ngb-modal-improved/ngb-modal-improved.service';
import { formatDateWithDots, formatDateWithDotsAtHour } from '../../../../shared/utils';
import { AdvanceAdjustmentModalComponent } from '../advance-adjustment-modal/advance-adjustment-modal.component';
import AdjustmentStatusEnum = ApiAdvanceAdjustment.StatusEnum;
import PaymentMethodEnum = ApiAdvancePayment.PaymentMethodEnum;
import StatusEnum = ApiAdvancePayment.StatusEnum;

@Component({
  selector: 'app-advance-detail-modal',
  templateUrl: './advance-detail-modal.component.html',
  styleUrls: ['./advance-detail-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class AdvanceDetailModalComponent implements OnInit {

  @Input() advanceId: number;
  @Input() canApprove = false;

  readonly statusEnum = StatusEnum;
  readonly adjustmentStatusEnum = AdjustmentStatusEnum;

  advance: ApiAdvancePayment;
  loading = false;
  actionInProgress = false;

  constructor(
      public activeModal: NgbActiveModal,
      private advancePaymentControllerService: AdvancePaymentControllerService,
      private modalService: NgbModalImproved,
      private globalEventManager: GlobalEventManagerService
  ) {
  }

  ngOnInit(): void {
    this.load().then();
  }

  async load(): Promise<void> {
    this.loading = true;
    try {
      const response = await this.advancePaymentControllerService
          .getAdvancePayment(this.advanceId)
          .pipe(take(1))
          .toPromise();
      if (response?.status === 'OK') {
        this.advance = response.data;
      } else {
        this.reportError();
      }
    } catch {
      this.reportError();
    } finally {
      this.loading = false;
    }
  }

  async confirmAdvance(): Promise<void> {
    if (!this.advance?.receiptDocument) {
      await this.globalEventManager.openMessageModal({
        type: 'warning',
        message: $localize`:@@advances.detail.receiptRequired:Attach the signed receipt before confirming the advance.`,
        options: { centered: true }
      });
      return;
    }
    if (this.actionInProgress) {
      return;
    }

    this.actionInProgress = true;
    try {
      const response = await this.advancePaymentControllerService
          .confirmAdvancePayment(this.advance.id)
          .pipe(take(1))
          .toPromise();
      if (response?.status === 'OK') {
        this.advance = response.data;
      } else {
        this.reportError();
      }
    } catch {
      this.reportError();
    } finally {
      this.actionInProgress = false;
    }
  }

  recordAdjustment(): void {
    const modal = this.modalService.open(AdvanceAdjustmentModalComponent, {
      size: 'lg',
      centered: true,
      backdrop: 'static'
    }, {
      advance: this.advance
    });
    modal.result.then(result => {
      if (result) {
        this.load().then();
      }
    });
  }

  async approveAdjustment(adjustment: ApiAdvanceAdjustment): Promise<void> {
    if (this.actionInProgress) {
      return;
    }

    this.actionInProgress = true;
    try {
      const response = await this.advancePaymentControllerService
          .confirmAdjustment(adjustment.id)
          .pipe(take(1))
          .toPromise();
      if (response?.status === 'OK') {
        await this.load();
      } else {
        this.reportError();
      }
    } catch {
      this.reportError();
    } finally {
      this.actionInProgress = false;
    }
  }

  close(): void {
    this.activeModal.close(this.advance);
  }

  get hasPendingReversal(): boolean {
    return this.advance?.adjustments?.some(adjustment =>
        adjustment.type === 'ADVANCE_REVERSAL' && adjustment.status === AdjustmentStatusEnum.RECORDED) ?? false;
  }

  statusLabel(status: string): string {
    switch (status) {
      case StatusEnum.RECORDED:
        return $localize`:@@advances.status.recorded:Recorded`;
      case StatusEnum.CONFIRMED:
        return $localize`:@@advances.status.confirmed:Confirmed`;
      case StatusEnum.REVERSED:
        return $localize`:@@advances.status.reversed:Reversed`;
      default:
        return status ?? '';
    }
  }

  paymentMethodLabel(method: string): string {
    switch (method) {
      case PaymentMethodEnum.CASH:
        return $localize`:@@advances.paymentMethod.cash:Cash`;
      case PaymentMethodEnum.CASHVIACOLLECTOR:
        return $localize`:@@advances.paymentMethod.cashViaCollector:Cash via collector`;
      case PaymentMethodEnum.BANKTRANSFER:
        return $localize`:@@advances.paymentMethod.bankTransfer:Bank transfer`;
      case PaymentMethodEnum.CHEQUE:
        return $localize`:@@advances.paymentMethod.cheque:Cheque`;
      default:
        return method ?? '';
    }
  }

  adjustmentTypeLabel(type: string): string {
    switch (type) {
      case 'ADVANCE_REVERSAL':
        return $localize`:@@advances.adjustment.type.advanceReversal:Advance reversal`;
      case 'CORRECTION':
        return $localize`:@@advances.adjustment.type.correction:Correction`;
      case 'ALLOCATION_REVERSAL':
        return $localize`:@@advances.adjustment.type.allocationReversal:Allocation reversal`;
      default:
        return type ?? '';
    }
  }

  adjustmentStatusLabel(status: string): string {
    switch (status) {
      case AdjustmentStatusEnum.RECORDED:
        return $localize`:@@advances.adjustment.status.recorded:Waiting for approval`;
      case AdjustmentStatusEnum.CONFIRMED:
        return $localize`:@@advances.adjustment.status.confirmed:Approved`;
      case AdjustmentStatusEnum.REVERSED:
        return $localize`:@@advances.adjustment.status.reversed:Reversed`;
      default:
        return status ?? '';
    }
  }

  formatDate(date: string): string {
    return formatDateWithDots(date);
  }

  formatDateTime(date: string): string {
    return formatDateWithDotsAtHour(date);
  }

  private reportError(): void {
    this.globalEventManager.push({
      action: 'error',
      notificationType: 'error',
      title: $localize`:@@advances.detail.error.title:Something went wrong`,
      message: $localize`:@@advances.detail.error.message:The advance could not be loaded or updated.`
    });
  }
}
