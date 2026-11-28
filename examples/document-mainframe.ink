@startuml
title Stock intake
mainframe class **Receiving model**\nWarehouse operations
class Manifest
class Container
Manifest *-- Container : lists
caption Figure 1. Each manifest lists its containers.
@enduml
