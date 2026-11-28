@startuml
title Route a pickup request
caption Source frontend %version()
participant Desk
participant Courier
!$route = %getenv("ROUTE")
!if $route == ""
!$route = "Standard"
!endif
Desk -> Courier: Use route $route
@enduml
