@startuml
actor Clerk
participant Register
participant Audit
autoactivate on

Clerk -> Register #LightBlue: Request a counted release
Register -> Audit: Check the review ledger
Audit --> Register: Ledger entries agree
return Confirm the counted release
@enduml
