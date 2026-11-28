@startuml
scale max 380*240
skinparam dpi 144
title Dispatch at print scale
class "Dispatch service" as Dispatch
class "Parcel record" as Parcel {
  trackingNumber : String
}
Dispatch --> Parcel : schedules
@enduml
