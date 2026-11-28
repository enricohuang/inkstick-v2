@startuml
!$locker ?= "Parcel locker"
!$slots = 2 * (3 + 1)
!log Preparing $slots compartments
participant "$locker" as Locker
Clerk -> Locker: Check $slots compartments
@enduml
