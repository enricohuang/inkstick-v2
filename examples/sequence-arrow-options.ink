@startuml
participant Desk
participant Tray
Desk -[#287D8E]> Tray: File the signed receipt
Tray -[dashed,#7166A1]> Desk: Request the archived copy
Desk -[hidden]> Tray: Wait for authorization
Desk --> Tray: Return the signed receipt
@enduml
