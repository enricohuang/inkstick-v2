@startuml
title Parcel review fields
class "Dispatch record" as Dispatch {
  +signature: String\r
  Operator sign-off\l
  .. Audit ..
  confirm()\l
  Printed\lSeal retained\r
}
enum Review {
  RECEIVED\l
  SEALED\r
}
Dispatch --> Review
@enduml
