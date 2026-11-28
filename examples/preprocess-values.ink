@startuml
!$locker ?= "Parcel locker"
!$slots ?= 2 * (3 + 1)
!assert $slots > 0 : "At least one compartment is required"
!log Preparing $slots compartments
!dump_memory before rendering
participant "$locker" as Locker
Clerk -> Locker: Check $slots compartments
@enduml
