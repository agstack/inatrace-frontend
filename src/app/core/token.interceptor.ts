import { Injectable } from '@angular/core';
import { HttpRequest, HttpHandler, HttpEvent, HttpInterceptor, HttpErrorResponse } from '@angular/common/http';
import { AuthService } from './auth.service';
import { ApiError } from '../../api/model/apiError';
import { Observable, of, throwError } from 'rxjs';
import { ToastrService } from 'ngx-toastr';
import { catchError } from 'rxjs/operators';
import { GlobalEventManagerService } from './global-event-manager.service';
import { ActivatedRoute, Router } from '@angular/router';

@Injectable()
export class TokenInterceptor implements HttpInterceptor {

  constructor(
    public auth: AuthService,
    public toasterService: ToastrService,
    public globalEventsManager: GlobalEventManagerService,
    public route: ActivatedRoute,
    private router: Router
  ) { }

  intercept(request: HttpRequest<any>, next: HttpHandler): Observable<HttpEvent<any>> {

    return next.handle(request).pipe(
      catchError((err: any) => {
        const beycoProviderFailure = err instanceof HttpErrorResponse && err.status === 503 &&
            /\/chain\/beyco-order\/company\//.test(request.url);
        // Supplier facility lookups report failures inside the selector that owns the query, so the
        // global toast must not duplicate that message (except for expired sessions, handled below).
        const supplierFacilitiesFailure = err instanceof HttpErrorResponse &&
            /\/chain\/facility\/list\/company\/\d+\/available-selling/.test(request.url);
        // The farmer geo-data upload owns its 400 message so it can explain the
        // coordinate/file problem and keep the edit form open.
        const farmerGeoDataUploadValidationFailure = err instanceof HttpErrorResponse &&
            err.status === 400 && /\/userCustomers\/\d+\/uploadGeoData$/.test(request.url);
        // The plot popup reports Geo-ID refresh failures in its own inline status.
        const geoIdRefreshFailure = err instanceof HttpErrorResponse &&
            /\/userCustomers\/\d+\/plots\/\d+\/updateGeoID$/.test(request.url);
        // The processing order screen owns this 400 so it can explain the missing
        // product association and offer a link to Products without a duplicate toast.
        // Keep the exception scoped to the request that implements that behavior.
        const productAssociationFailure = err instanceof HttpErrorResponse &&
            err.status === 400 && request.method === 'PUT' &&
            /\/chain\/processing-order$/.test(request.url) &&
            (err.error as ApiError)?.status === ApiError.StatusEnum.PRODUCTASSOCIATIONREQUIRED;
        if (err instanceof HttpErrorResponse) {
          try {
            if (beycoProviderFailure) {
              // The Beyco caller displays the provider error in its own context.
            } else if (err.status === 401) {
              if (err.url.endsWith('/login')) {
                const message = $localize`:@@tokenInterceptor.login.message:Wrong username or password`;
                const title = $localize`:@@tokenInterceptor.login.title:Error`;
                this.toasterService.error(message, title);
              } else if (err.url.endsWith('/logout')) {
                // nothing to do
              } else if (err.url.endsWith('/user/profile') && this.pathsToIgnore()) {
                // landing or get started page, ignore
              } else {
                this.auth.logout().then();
                const message = $localize`:@@tokenInterceptor.logout.message:Your session has expired`;
                const title = $localize`:@@tokenInterceptor.logout.title:Error`;
                this.toasterService.error(message, title);
              }
            } else if (err.status === 403) {
              if (!supplierFacilitiesFailure && !geoIdRefreshFailure) {
                const message = $localize`:@@tokenInterceptor.403.message:Unauthorized access`;
                const title = $localize`:@@tokenInterceptor.403.title:Error`;
                this.toasterService.error(message, title);
              }
            } else if (err.status === 400) {
              if (!supplierFacilitiesFailure && !farmerGeoDataUploadValidationFailure
                  && !geoIdRefreshFailure && !productAssociationFailure) {
                const message = err.error && err.error.errorMessage
                    ? err.error.errorMessage
                    : $localize`:@@tokenInterceptor.400.message:Request could not be completed. Please review the entered data and try again.`;
                const title = $localize`:@@tokenInterceptor.400.title:Communication error!`;
                this.toasterService.error(message, title);
              }
            } else {
              if (!supplierFacilitiesFailure && !geoIdRefreshFailure) {
                const message = $localize`:@@tokenInterceptor.other.message:Please reload the page.`;
                const title = $localize`:@@tokenInterceptor.other.title:Communication error!`;
                this.toasterService.error(message, title);
              }
            }
          } catch (e) {
            const message = $localize`:@@tokenInterceptor.catch.message:Please reload the page.`;
            const title = $localize`:@@tokenInterceptor.catch.title:Communication error!`;
            this.toasterService.error(message, title);
          } finally {
            this.globalEventsManager.showLoading(false);
          }
        }
        // Beyco provider failures must reach the offer's error callback. Treating
        // them as a successful emission would report an offer as created.
        if (beycoProviderFailure) {
          return throwError(err);
        }
        return of(err);
      })
    );
  }

  pathsToIgnore(){
    const landingUrlTemplate = '/([a-z]{2})/';
    return (Array.isArray(window.location.pathname.match(landingUrlTemplate)) && this.router.url === '/');
  }

}
