@startuml
title Harbor layout
class "Manifest desk" as Harbor.Receiving.Manifest {
  +reference: String
}
interface Harbor.Dispatch.Gate
Harbor.Receiving.Manifest ..> Harbor.Dispatch.Gate : route
@enduml
