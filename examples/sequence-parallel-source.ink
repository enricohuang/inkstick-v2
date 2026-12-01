@startuml
!pragma teoz true
participant Dispatch
participant Driver
participant Office
participant Archive
autonumber
Dispatch -> Driver : Arrange pickup
& Office -> Archive : File the manifest
Driver --> Dispatch : Confirm the time
@enduml
