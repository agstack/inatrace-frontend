# Company operations

The day-to-day record of a cooperative: what came in from farmers, what was done to it, what was paid for it, and who the farmers are.

The currently active company is displayed when opening the company tab. "Deliveries" tab of "My stock" is opened by default.

## Company users

On the company's Users tab, a company administrator can add an existing active
account by entering its complete email address and choosing a company role.
The account is associated immediately; this flow does not send an invitation.
The exact-email lookup requires a backend that provides the company user-candidate
endpoint. Editing or removing existing members remains available to system and
regional administrators according to their existing permissions.

## Deliveries

Shows deliveries of semi-products from farmers and collectors. By selecting a facility, new deliveries can be recorded by clicking "Add delivery" or "Add bulk delivery".

![Company_purchases](images/inatrace_company_deliveries.png)

## Processing

This is where processing actions are recorded, e.g., roasting green coffee beans to make roasted coffee beans. Input and output items and quantity are defined and processing evidence can be added.

A company administrator can reorder the facility cards so the screen follows the
company's workflow. The order is shared by the company's users and survives a
reload. Companies that never configured an order keep the default facility-type
and name order; facilities added later appear at the end. Reordering requires a
backend that provides the facility-order endpoint; against an older backend the
cards keep the default order and the reorder action is rejected.

![Company_processing](images/inatrace_company_processing_action.png)
![Company_processing](images/inatrace_company_processing_action_quantities.png)

## Payments

On this tab payments to farmers and collectors are recorded.

The payment list displays and filters the recorded payment type. A missing type is
shown as `-`; it is not inferred from the delivery's preferred payment method.
Filtering by payment type requires a backend that supports the `paymentType` filter.
The Excel export still uses the delivery payment preference and does not apply the
list filters, so its value can differ from the list. Bulk-payment creation currently
records bank transfer for its individual payments; the list shows that recorded type.

![Company_payments](images/inatrace_company_payments.png)

## Farmers and collectors

Here, farmers and collectors with their personal and banking details are recorded. For each farmer and collector there is also an aggregation of past payments. Each person has a unique QR code.

![Company_farmers_collectors](images/inatrace_farmer_profile_1.png)
![Company_farmers_collectors](images/inatrace_farmer_profile_2.png)
