import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { NgbPaginationModule, NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';
import { CoreModule } from '../../core/core.module';
import { ComponentsModule } from '../../components/components.module';
import { LayoutModule } from '../../layout/layout.module';
import { SharedModule } from '../../shared/shared.module';
import { CompanyCommonModule } from '../company-common/company-common.module';
import { CompanyAdvancesRoutingModule } from './company-advances-routing.module';
import { AdvancesListComponent } from './advances-list/advances-list.component';
import { AdvanceFormModalComponent } from './advance-form-modal/advance-form-modal.component';
import { AdvanceDetailModalComponent } from './advance-detail-modal/advance-detail-modal.component';
import { AdvanceAdjustmentModalComponent } from './advance-adjustment-modal/advance-adjustment-modal.component';

@NgModule({
  declarations: [
    AdvancesListComponent,
    AdvanceFormModalComponent,
    AdvanceDetailModalComponent,
    AdvanceAdjustmentModalComponent
  ],
  imports: [
    CommonModule,
    CompanyAdvancesRoutingModule,
    CoreModule,
    ComponentsModule,
    LayoutModule,
    SharedModule,
    CompanyCommonModule,
    FontAwesomeModule,
    NgbPaginationModule,
    NgbTooltipModule,
    ReactiveFormsModule
  ]
})
export class CompanyAdvancesModule {
}
