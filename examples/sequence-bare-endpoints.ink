@startuml
participant "Receiving desk" as front.desk
database 倉庫
queue "Release tray" as 17

front.desk -> 倉庫: Request stocked items
倉庫 --> front.desk: Confirm received quantities
front.desk -> 17: Prepare release
17 ->]: Release to carrier
@enduml
