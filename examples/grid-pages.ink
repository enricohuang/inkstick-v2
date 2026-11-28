@startuml(id=review) dispatch-review
scale 1.2
page 2x2
skinparam pageMargin 8
skinparam pageExternalColor LightGray
skinparam pageBorderColor #468
title Parcel intake
class "Dispatch desk" as Desk
class "Parcel record" as Parcel
Desk -- Parcel : accepts
newpage
title Parcel transfer
class "Transfer receipt" as Receipt
@enduml
