@startuml
uml 1.5
diagram deployment
allowmixing
node "Dispatch workstation" as workstation {
  component "Dispatch console" as console {
    class ticket
    artifact "dispatch.exe" as binary
  }
}
@enduml
