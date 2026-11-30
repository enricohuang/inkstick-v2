@startuml
title Parcel names
set separator none
class "Receiving desk" as Ops.Receiving
class Ops.Dispatch
Ops.Receiving -- Ops.Dispatch : route
set namespaceSeparator .
class Ops.Registry
@enduml
