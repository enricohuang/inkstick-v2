@startuml gates
title Gate handoff
Loader -> Dispatcher: Review loading gate
Dispatcher --> Loader: $success("Gate open")
@enduml
