<style>
  title {
    BackgroundColor AliceBlue
    LineColor #34566d
    LineThickness 2
  }
  classDiagram {
    legend {
      BackgroundColor Honeydew|White
      LineColor #3e7180
      LineStyle 6-2
    }
  }
</style>
title Shipping checks
legend
Use a separate record for each sample.
end legend
class Sample
class Check
Check -- Sample
