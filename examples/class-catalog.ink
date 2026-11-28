@startuml
title Parcel dispatch
package Supply {
  class "Dispatch" as Dispatch {
    +reference: String
    +release(): Boolean
  }
  class "Parcel" as Parcel {
    -weightKg: Real
  }
}
interface "Tracking" as Tracking
Dispatch ..|> Tracking
Dispatch --> Parcel : queues
@enduml
