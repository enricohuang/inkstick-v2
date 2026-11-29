@startuml
participant Dispatch

Dispatch -> Tray **: Open the receiving tray
Tray --> Dispatch: Confirm the available space
Dispatch -> Tray !!: Close the receiving tray
@enduml
