import { of } from 'rxjs';
import { UsersService } from './users.service';

describe('UsersService company user lookup', () => {
  let users: any;
  let companies: any;
  let auth: any;
  let service: UsersService;

  beforeEach(() => {
    users = jasmine.createSpyObj('users', ['adminListUsersByMap', 'regionalAdminListUsersByMap']);
    companies = jasmine.createSpyObj('companies', ['findCompanyUserCandidate']);
    auth = { userProfile$: of({role: 'USER'}) };
    service = new UsersService(users, auth, companies);
    service.companyId = 12;
    companies.findCompanyUserCandidate.and.returnValue(of({data: [{id: 4, email: 'user@example.test'}]}));
  });

  it('does not search by partial input', () => {
    service.makeQuery('user').subscribe(result => expect(result.results).toEqual([]));
    expect(companies.findCompanyUserCandidate).not.toHaveBeenCalled();
    expect(users.adminListUsersByMap).not.toHaveBeenCalled();
  });

  it('uses exact email and the selected company for a company admin', () => {
    service.makeQuery(' user@example.test ').subscribe(result => expect(result.results.length).toBe(1));
    expect(companies.findCompanyUserCandidate).toHaveBeenCalledWith(12, 'user@example.test');
    expect(users.adminListUsersByMap).not.toHaveBeenCalled();
  });

  it('preserves the system administrator search', () => {
    auth.userProfile$ = of({role: 'SYSTEM_ADMIN'});
    users.adminListUsersByMap.and.returnValue(of({data: {items: [], count: 0}}));
    service.makeQuery('user').subscribe();
    expect(users.adminListUsersByMap).toHaveBeenCalled();
    expect(companies.findCompanyUserCandidate).not.toHaveBeenCalled();
  });
});
