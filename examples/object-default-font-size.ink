@startuml
skinparam DefaultFontSize -22
skinparam ObjectFontSize<<Verified>> 26
title Dispatch pickup
object "Transfer log" as Transfer <<Verified>> {
  parcel = arrived
}
object Receipt
Transfer -- Receipt : includes
note right of Transfer : verify stamp
@enduml
