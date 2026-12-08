import { of } from 'rxjs';

import { CompanyLeftPanelComponent } from './company-left-panel.component';

describe('CompanyLeftPanelComponent (advances navigation)', () => {
  function create(companyIds: number[]): CompanyLeftPanelComponent {
    const authService = {
      userProfile$: of({
        id: 7,
        role: 'USER',
        companyIds,
        companyIdsAdmin: []
      })
    };
    const selectedCompanyService = {
      selectedCompanyProfile$: of({
        id: 5,
        name: 'Acme',
        logo: null,
        supportsCollectors: false,
        companyRoles: []
      })
    };
    const selfOnboardingService = {
      addFacilityCurrentStep$: of(0),
      addProcessingActionCurrentStep$: of(0)
    };

    return new CompanyLeftPanelComponent(
        {} as any,
        authService as any,
        selectedCompanyService as any,
        selfOnboardingService as any
    );
  }

  it('shows the advances link only to enrolled members', () => {
    const member = create([5]);
    member.ngOnInit();
    expect(member.isCompanyMember).toBeTrue();

    const stranger = create([8]);
    stranger.ngOnInit();
    expect(stranger.isCompanyMember).toBeFalse();
  });
});
