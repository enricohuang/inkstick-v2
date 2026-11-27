diagram class
interface Catalog {
  + lookup(): Entry
}
datatype Price {
  currency: Money
}
enum Availability {
  Available
  Reserved
}
class Library
Library ..|> Catalog
