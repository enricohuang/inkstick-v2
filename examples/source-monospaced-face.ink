skinparam DefaultFontName mono
skinparam DefaultMonospacedFontName mono

actor Scanner
participant Desk <<""Dispatch mode"">>
Scanner -> Desk : Check ""Cargo17""

note right of Desk
Parcel ""Seal42""
<font:mono>Operator entry</font>
<code>
scan(17)
</code>
end note

skinparam defaultMonospaced {
  FontName diagram
}
