diagram package
package Library {
  package Shelf {
    class Book
    class Reader
  }
}
class Catalog
Reader ..> Book
Catalog ..> Book
