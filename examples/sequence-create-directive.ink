@startuml
actor Dispatcher

Dispatcher -> Inventory: Reserve an available slot
create Release
Release <- Inventory: Create release packet
Release -> Dispatcher: Send pickup confirmation
@enduml
