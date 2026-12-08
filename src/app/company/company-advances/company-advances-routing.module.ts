import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { AdvancesListComponent } from './advances-list/advances-list.component';

const routes: Routes = [
  {
    path: '',
    component: AdvancesListComponent,
    data: {
      drobtinice: {
        title: '',
        goBack: false
      }
    }
  }
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class CompanyAdvancesRoutingModule {
}
