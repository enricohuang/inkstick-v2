@startuml
<style>
class {
  BackgroundColor LightYellow
  header {
    BackgroundColor LightBlue
    FontColor DarkRed
  }
}
header {
  FontSize 20
}
</style>
header Dispatch documentation
class "Transfer receipt" as Receipt {
  + issuedAt: Instant
  + confirm()
}
@enduml
