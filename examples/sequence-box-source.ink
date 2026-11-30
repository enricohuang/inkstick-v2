@startuml
!pragma teoz true
box "Pickup service" #LightBlue
  participant "Pickup desk" as Desk
  box "Controlled compartment" #Ivory
    participant "Parcel locker" as Locker
  end box
end box
participant "Receipt archive" as Archive

Desk -> Locker: Open the compartment
Desk -> Archive: Send the signed receipt
@enduml
