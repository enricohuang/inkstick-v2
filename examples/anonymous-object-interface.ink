@startuml
object "Sorting station" as Station
newpage ()- Station : receive return
Station --() Receipt : record return
@enduml
