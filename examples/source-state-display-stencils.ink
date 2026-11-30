@startuml
state Dispatch {
  state Entry <<entryPoint>>
  state Receive <<inputPin>>
  state Deliver <<sdlreceive>>
  state Completed <<expansionOutput>>
  state Exit <<exitPoint>>
  Entry --> Receive
  Receive --> Deliver : accept
  Deliver --> Completed : record
  Completed --> Exit
}
[*] --> Entry
Exit --> [*]
@enduml
