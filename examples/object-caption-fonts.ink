@startuml
skinparam ObjectAttributeFontSize 22
skinparam object {
  FontColor DarkBlue
  AttributeFontName Monospaced
}
class Manifest
object "Active cart" as Cart <<Transit>> {
  status = queued
}
map Archive {
  status => archived
}
@enduml
