@startuml
<style>
root {
  group {
    BackgroundColor LightBlue
    LineColor Navy
  }
  groupHeader {
    BackgroundColor Ivory
    FontColor DarkGreen
  }
  sequenceDiagram {
    group {
      BackgroundColor HoneyDew
      RoundCorner 20
    }
  }
}
</style>
participant Librarian
participant "Tool cabinet" as Cabinet

group Validate the request [Active membership]
  Librarian -> Cabinet: Scan member card
end
partition Inventory
  Librarian -> Cabinet: Record the loan
end
@enduml
