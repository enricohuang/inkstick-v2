diagram class
interface "Receipt repository" as Repository {
  + save(receipt: Receipt): void
}

class "File archive" as Archive
Archive ..|> Repository
