@startuml
title Receiving and dispatch compartments
namespace Receiving {
  class Parcel {
    receivingBin : String
    accept()
  }
}
namespace Dispatch {
  class Parcel {
    dispatchRoute : String
    send()
  }
  hide Parcel methods
}
hide Receiving.Parcel attributes
Receiving.Parcel --> Dispatch.Parcel
@enduml
