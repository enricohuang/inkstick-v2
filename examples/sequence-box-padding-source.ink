@startuml
skinparam BoxPadding 18
box "Pickup service" #LightBlue
  participant "Pickup desk" as Desk
  participant "Parcel locker" as Locker
end box
box "Receipt archive" #Ivory
  participant "Archive desk" as Archive
end box

Desk -> Locker: Open
Desk -> Archive: File the receipt
@enduml
