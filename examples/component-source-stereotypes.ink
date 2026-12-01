@startuml
skinparam DefaultFontSize -23
component "Voucher service" as Voucher <<Verified>>
[Persistence] as Feed <<Record>>
Voucher --> Feed : store receipt
@enduml
