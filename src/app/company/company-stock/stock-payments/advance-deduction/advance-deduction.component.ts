import { ChangeDetectionStrategy, Component, Input, OnDestroy, OnInit } from '@angular/core';
import { UntypedFormControl, UntypedFormGroup } from '@angular/forms';
import { Subscription } from 'rxjs';
import { take } from 'rxjs/operators';
import { AdvancePaymentControllerService } from '../../../../../api/api/advancePaymentController.service';
import { CompanyControllerService } from '../../../../../api/api/companyController.service';
import { AdvanceAllocationControllerService } from '../../../../../api/api/advanceAllocationController.service';
import { ApiAdvanceAllocation } from '../../../../../api/model/apiAdvanceAllocation';
import { ApiAdvancePayment } from '../../../../../api/model/apiAdvancePayment';
import { FarmerOpenAdvancesService } from '../../../../shared-services/farmer-open-advances.service';
import { AuthService } from '../../../../core/auth.service';
import { GlobalEventManagerService } from '../../../../core/global-event-manager.service';
import { ApiCompanyUser } from '../../../../../api/model/apiCompanyUser';
import AllocationStatusEnum = ApiAdvanceAllocation.StatusEnum;
import CompanyRoleEnum = ApiCompanyUser.CompanyRoleEnum;

/**
 * Delivery-side deduction of a confirmed farmer advance.
 *
 * <p>The actual payment amount is the shared "Amount paid to the farmer" control.
 * This component selects the advance, suggests the maximum, keeps the advance
 * fields in sync and explains the resulting balances.
 */
@Component({
  selector: 'app-advance-deduction',
  templateUrl: './advance-deduction.component.html',
  styleUrls: ['./advance-deduction.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class AdvanceDeductionComponent implements OnInit, OnDestroy {

  @Input() companyId: number;
  @Input() farmerId: number;
  @Input() stockOrderId: number;
  @Input() payable = 0;
  @Input() currency: string;
  @Input() paymentForm: UntypedFormGroup;
  @Input() paymentId: number;
  @Input() readOnly = false;

  readonly allocationStatusEnum = AllocationStatusEnum;

  advancesCodebook: FarmerOpenAdvancesService;
  advanceForm = new UntypedFormControl(null);
  openAdvances: ApiAdvancePayment[] = [];
  selectedAdvance: ApiAdvancePayment;
  allocations: ApiAdvanceAllocation[] = [];

  loading = false;
  noDeduction = false;
  isOffsetting = false;
  maxDeduction = 0;
  resultingAdvanceOpen = 0;
  resultingDeliveryBalance = 0;
  limitMessage = '';
  canApprove = false;

  private syncing = false;
  private subscriptions: Subscription[] = [];

  constructor(
      private advancePaymentControllerService: AdvancePaymentControllerService,
      private advanceAllocationControllerService: AdvanceAllocationControllerService,
      private authService: AuthService,
      private companyControllerService: CompanyControllerService,
      private globalEventManager: GlobalEventManagerService
  ) {
  }

  async ngOnInit(): Promise<void> {
    if (!this.companyId || !this.farmerId || !this.paymentForm) {
      return;
    }

    this.advancesCodebook = new FarmerOpenAdvancesService(
        this.advancePaymentControllerService, this.companyId, this.farmerId);
    this.isOffsetting = this.paymentForm.get('paymentType').value === 'OFFSETTING';

    this.subscriptions.push(
        this.paymentForm.get('paymentType').valueChanges.subscribe(type => this.onPaymentTypeChanged(type)),
        this.paymentForm.get('amount').valueChanges.subscribe(amount => this.onAmountChanged(amount))
    );

    await this.resolveApprovalRole();

    if (this.readOnly) {
      await this.loadAllocations();
      return;
    }

    await this.loadAdvances();
    this.applyInitialSuggestion();
  }

  ngOnDestroy(): void {
    this.subscriptions.forEach(subscription => subscription.unsubscribe());
  }

  onAdvanceChange(advance: ApiAdvancePayment): void {
    if (!advance) {
      this.clearDeduction();
      return;
    }
    this.selectAdvance(advance, true);
  }

  totalOpen(): number {
    return this.openAdvances.reduce((total, advance) => total + Number(advance.openAmount ?? 0), 0);
  }

  useMaximum(): void {
    if (!this.selectedAdvance) {
      return;
    }
    this.setDeductionAmount(this.maxDeduction);
  }

  clearDeduction(): void {
    this.noDeduction = true;
    this.selectedAdvance = null;
    this.advanceForm.setValue(null);
    this.clearAdvanceFields();
    this.limitMessage = '';
    this.updatePreview();
  }

  useAdvance(): void {
    if (!this.openAdvances.length) {
      return;
    }
    this.noDeduction = false;
    this.selectAdvance(this.openAdvances[0], true);
  }

  onPaymentTypeChanged(type: string): void {
    this.isOffsetting = type === 'OFFSETTING';
    if (this.readOnly) {
      return;
    }
    if (!this.isOffsetting) {
      this.clearAdvanceFields();
      this.updatePreview();
      return;
    }
    if (!this.selectedAdvance && !this.noDeduction && this.openAdvances.length) {
      this.selectAdvance(this.openAdvances[0], true);
    } else if (this.selectedAdvance) {
      const amount = Math.min(this.currentAmount(), this.maxDeduction);
      if (amount !== this.currentAmount()) {
        this.setDeductionAmount(amount);
      } else {
        this.setAdvanceFields(this.selectedAdvance, amount);
      }
    }
  }

  async confirmAllocation(allocation: ApiAdvanceAllocation): Promise<void> {
    try {
      const response = await this.advanceAllocationControllerService
          .confirmAllocation(allocation.id)
          .pipe(take(1))
          .toPromise();
      if (response?.status === 'OK') {
        await this.loadAllocations();
      } else {
        this.reportApprovalError();
      }
    } catch {
      this.reportApprovalError();
    }
  }

  statusLabel(status: string): string {
    switch (status) {
      case AllocationStatusEnum.RECORDED:
        return $localize`:@@advanceDeduction.status.recorded:Recorded - waiting for supervisor approval`;
      case AllocationStatusEnum.CONFIRMED:
        return $localize`:@@advanceDeduction.status.confirmed:Confirmed`;
      case AllocationStatusEnum.REVERSED:
        return $localize`:@@advanceDeduction.status.reversed:Reversed`;
      default:
        return status ?? '';
    }
  }

  private async resolveApprovalRole(): Promise<void> {
    try {
      const user = await this.authService.userProfile$.pipe(take(1)).toPromise();
      const response = await this.companyControllerService.getCompanyUsers(this.companyId).pipe(take(1)).toPromise();
      const membership = response?.data?.find(companyUser => companyUser.id === user?.id);
      this.canApprove = membership?.companyRole === CompanyRoleEnum.MANAGER
          || membership?.companyRole === CompanyRoleEnum.COMPANYADMIN;
    } catch {
      this.canApprove = false;
    }
  }

  private reportApprovalError(): void {
    this.globalEventManager.push({
      action: 'error',
      notificationType: 'error',
      title: $localize`:@@advanceDeduction.approve.error.title:Something went wrong`,
      message: $localize`:@@advanceDeduction.approve.error.message:The deduction could not be confirmed.`
    });
  }

  private async loadAdvances(): Promise<void> {
    this.loading = true;
    try {
      const response = await this.advancesCodebook.makeQuery().pipe(take(1)).toPromise();
      this.openAdvances = response?.results ?? [];
      if (this.openAdvances.length) {
        this.selectAdvance(this.openAdvances[0], false);
      }
    } catch {
      this.openAdvances = [];
    } finally {
      this.loading = false;
    }
  }

  private async loadAllocations(): Promise<void> {
    if (!this.paymentId || !this.stockOrderId) {
      return;
    }
    this.loading = true;
    try {
      const response = await this.advanceAllocationControllerService.listAdvanceAllocationsByMap({
        id: this.companyId,
        stockOrderId: this.stockOrderId,
        limit: 100,
        offset: 0
      }).pipe(take(1)).toPromise();
      this.allocations = (response?.data?.items ?? [])
          .filter(allocation => allocation.paymentId === this.paymentId);
    } catch {
      this.allocations = [];
    } finally {
      this.loading = false;
    }
  }

  private applyInitialSuggestion(): void {
    if (!this.openAdvances.length) {
      this.updatePreview();
      return;
    }
    this.noDeduction = false;
    this.selectAdvance(this.openAdvances[0], true);
    this.paymentForm.get('paymentType').setValue('OFFSETTING');
    this.isOffsetting = true;
  }

  private selectAdvance(advance: ApiAdvancePayment, suggestAmount: boolean): void {
    this.selectedAdvance = advance;
    this.noDeduction = false;
    this.advanceForm.setValue(advance);
    this.maxDeduction = Math.min(Number(advance.openAmount ?? 0), Number(this.payable ?? 0));
    if (suggestAmount || !this.currentAmount() || this.currentAmount() > this.maxDeduction) {
      this.setDeductionAmount(this.maxDeduction);
    } else {
      this.setAdvanceFields(advance, this.currentAmount());
      this.updatePreview();
    }
  }

  private setDeductionAmount(amount: number): void {
    const value = Math.max(0, Math.min(Number(amount), this.maxDeduction));
    this.syncing = true;
    this.paymentForm.get('amount').setValue(value);
    this.syncing = false;
    this.setAdvanceFields(this.selectedAdvance, value);
  }

  private setAdvanceFields(advance: ApiAdvancePayment, amount: number): void {
    this.syncing = true;
    this.paymentForm.get('advancePaymentId').setValue(advance?.id ?? null, {emitEvent: false});
    this.paymentForm.get('advanceAmount').setValue(amount, {emitEvent: false});
    this.syncing = false;
    this.updatePreview();
  }

  private clearAdvanceFields(): void {
    this.syncing = true;
    this.paymentForm.get('advancePaymentId').setValue(null, {emitEvent: false});
    this.paymentForm.get('advanceAmount').setValue(null, {emitEvent: false});
    this.syncing = false;
  }

  private onAmountChanged(value: number): void {
    if (this.syncing || this.readOnly || !this.isOffsetting || !this.selectedAdvance || this.noDeduction) {
      this.updatePreview();
      return;
    }

    const amount = Number(value ?? 0);
    if (amount > this.maxDeduction) {
      this.limitMessage = $localize`:@@advanceDeduction.limit.message:The deduction is limited to ${this.maxDeduction} ${this.currency}`;
      this.setDeductionAmount(this.maxDeduction);
      return;
    }
    if (amount <= 0) {
      this.noDeduction = true;
      this.clearAdvanceFields();
      this.updatePreview();
      return;
    }

    this.limitMessage = '';
    this.paymentForm.get('advanceAmount').setValue(amount, {emitEvent: false});
    this.updatePreview();
  }

  private currentAmount(): number {
    return Number(this.paymentForm.get('amount').value ?? 0);
  }

  private updatePreview(): void {
    const amount = this.currentAmount();
    this.resultingAdvanceOpen = Math.max(0,
        Number(this.selectedAdvance?.openAmount ?? 0) - (this.noDeduction ? 0 : amount));
    this.resultingDeliveryBalance = Math.max(0, Number(this.payable ?? 0) - amount);
  }
}
