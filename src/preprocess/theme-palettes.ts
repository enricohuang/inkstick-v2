interface ThemePalette {
  readonly page?: string;
  readonly ink: string;
  readonly border: string;
  readonly arrow: string;
  readonly activation: string;
  readonly helpers?: Readonly<Record<string, string>>;
}

// Bounded paint and helper observations from original Sequence diagrams
// rendered with PlantUML MIT 1.2026.8. See the public theme list and
// “Coloring message with some procedures” at https://plantuml.com/theme.
export const themePalettes: Readonly<Record<string, ThemePalette>> = {
  "amiga": {
    page: "#0B58A8", ink: "#FFF", border: "#FFF", arrow: "#FFF",
    activation: "#0B58A8",
  },
  "aws-orange": {
    ink: "#4E5D6C", border: "#EC7211", arrow: "#EC7211",
    activation: "#8191A3",
    helpers: {"success": "#1D8102", "failure": "#D13212", "warning": "#EC7211"},
  },
  "black-knight": {
    ink: "#FFF", border: "#262626", arrow: "#303030",
    activation: "#3A3A3A",
    helpers: {"success": "#0F0", "failure": "#F00", "warning": "#FF8000"},
  },
  "bluegray": {
    ink: "#5A5A5A", border: "#33B2E2", arrow: "#009FDB",
    activation: "#F5F5F5",
    helpers: {"success": "#B5BD00", "failure": "#CF2A2A", "warning": "#EA7400"},
  },
  "blueprint": {
    page: "#003153", ink: "#D9D3D0", border: "#D9D3D0", arrow: "#D9D3D0",
    activation: "#003153",
  },
  "carbon-gray": {
    ink: "#262626", border: "#C6C6C6", arrow: "#C6C6C6",
    activation: "#F4F4F4",
    helpers: {"success": "#262626", "failure": "#262626", "warning": "#262626"},
  },
  "cerulean": {
    ink: "#343A40", border: "#2FA4E7", arrow: "#2FA4E7",
    activation: "#EDF0F2",
    helpers: {"success": "#73A839", "failure": "#C71C22", "warning": "#DD5600"},
  },
  "cerulean-outline": {
    ink: "#343A40", border: "#2FA4E7", arrow: "#2FA4E7",
    activation: "transparent",
    helpers: {"success": "#73A839", "failure": "#C71C22", "warning": "#DD5600"},
  },
  "cloudscape-design": {
    ink: "#000716", border: "#0972D3", arrow: "#A4AAB0",
    activation: "#EEE",
    helpers: {"success": "#037F0C", "failure": "#D91515", "warning": "#ECDD00"},
  },
  "crt-amber": {
    page: "#282828", ink: "#FFB000", border: "#FFB000", arrow: "#FFB000",
    activation: "#282828",
  },
  "crt-green": {
    page: "#282828", ink: "#3F3", border: "#3F3", arrow: "#3F3",
    activation: "#282828",
  },
  "cyborg": {
    ink: "#FFF", border: "#55B2DE", arrow: "#2A9FD6",
    activation: "#777",
    helpers: {"success": "#77B300", "failure": "#C00", "warning": "#F80"},
  },
  "cyborg-outline": {
    ink: "#FFF", border: "#55B2DE", arrow: "#2A9FD6",
    activation: "transparent",
    helpers: {"success": "#77B300", "failure": "#C00", "warning": "#F80"},
  },
  "hacker": {
    ink: "#FFF", border: "#D3F198", arrow: "#B5E853",
    activation: "#557F91",
    helpers: {"success": "#90A959", "failure": "#AC4142", "warning": "#F4BF75"},
  },
  "lightgray": {
    ink: "#303030", border: "#F3F3F3", arrow: "#E2E2E2",
    activation: "#DBDBDB",
    helpers: {"success": "#393", "failure": "#F33", "warning": "#FFAE42"},
  },
  "mars": {
    page: "#F9F9F9", ink: "#000", border: "#191919", arrow: "#191919",
    activation: "#FFF",
  },
  "materia": {
    ink: "#222", border: "#2196F3", arrow: "#2196F3",
    activation: "#FFF",
    helpers: {"success": "#4CAF50", "failure": "#E51C23", "warning": "#FF9800"},
  },
  "materia-outline": {
    ink: "#222", border: "#2196F3", arrow: "#2196F3",
    activation: "transparent",
    helpers: {"success": "#4CAF50", "failure": "#E51C23", "warning": "#FF9800"},
  },
  "metal": {
    ink: "#4D4D4D", border: "#B7B6B5", arrow: "#E5E4E2",
    activation: "#CDCDCD-#9A9A9A",
    helpers: {"success": "#393", "failure": "#B7410E", "warning": "#FFD700"},
  },
  "mimeograph": {
    page: "#D9D3D0", ink: "#9275B6", border: "#9275B6", arrow: "#9275B6",
    activation: "#D9D3D0",
  },
  "minty": {
    ink: "#FFF", border: "#78C2AD", arrow: "#78C2AD",
    activation: "#DB878B",
    helpers: {"success": "#56CC9D", "failure": "#FF7851", "warning": "#FFCE67"},
  },
  "mono": {
    page: "#FFFFFF", ink: "#000", border: "#000", arrow: "#000",
    activation: "#FFF",
  },
  "plain": {
    page: "#FFFFFF", ink: "#000", border: "#000", arrow: "#000",
    activation: "#FFF",
  },
  "reddress-darkblue": {
    page: "#777777", ink: "#BBB", border: "#1B1B1B", arrow: "#FFF",
    activation: "#575757",
  },
  "reddress-darkgreen": {
    page: "#777777", ink: "#BBB", border: "#1B1B1B", arrow: "#FFF",
    activation: "#575757",
  },
  "reddress-darkorange": {
    page: "#777777", ink: "#BBB", border: "#1B1B1B", arrow: "#FFF",
    activation: "#575757",
  },
  "reddress-darkred": {
    page: "#777777", ink: "#BBB", border: "#1B1B1B", arrow: "#FFF",
    activation: "#575757",
  },
  "reddress-lightblue": {
    page: "#FFFFFF", ink: "#333", border: "#AAA", arrow: "#000",
    activation: "#E0E0E0",
  },
  "reddress-lightgreen": {
    page: "#FFFFFF", ink: "#333", border: "#AAA", arrow: "#000",
    activation: "#E0E0E0",
  },
  "reddress-lightorange": {
    page: "#FFFFFF", ink: "#333", border: "#AAA", arrow: "#000",
    activation: "#E0E0E0",
  },
  "reddress-lightred": {
    page: "#FFFFFF", ink: "#333", border: "#AAA", arrow: "#000",
    activation: "#E0E0E0",
  },
  "sandstone": {
    ink: "#FFF", border: "#2D547A", arrow: "#325D88",
    activation: "#807E77",
    helpers: {"success": "#93C54B", "failure": "#D9534F", "warning": "#F47C3C"},
  },
  "silver": {
    ink: "#303030", border: "#F1F1F1", arrow: "#EEE",
    activation: "#DEDEDE",
    helpers: {"success": "#393", "failure": "#F33", "warning": "#FFAE42"},
  },
  "sketchy": {
    ink: "#FFF", border: "#333", arrow: "#333",
    activation: "#4D4D4D",
    helpers: {"success": "#28A745", "failure": "#DC3545", "warning": "#FFC107"},
  },
  "sketchy-outline": {
    ink: "#2E2E2E", border: "#333", arrow: "#333",
    activation: "#4D4D4D",
    helpers: {"success": "#28A745", "failure": "#DC3545", "warning": "#FFC107"},
  },
  "spacelab": {
    ink: "#FFF", border: "#304D6D", arrow: "#446E9B",
    activation: "#6B6B6B-#6B6B6B",
    helpers: {"success": "#3CB521", "failure": "#CD0200", "warning": "#D47500"},
  },
  "spacelab-white": {
    page: "#FFFFFF", ink: "#FFF", border: "#304D6D", arrow: "#446E9B",
    activation: "#6B6B6B-#6B6B6B",
    helpers: {"success": "#3CB521", "failure": "#CD0200", "warning": "#D47500"},
  },
  "sunlust": {
    page: "#FDF6E3", ink: "#000", border: "#268BD2", arrow: "#657B83",
    activation: "#FFF",
  },
  "superhero": {
    ink: "#FFF", border: "#E58748", arrow: "#DF691A",
    activation: "#717D89",
    helpers: {"success": "#5CB85C", "failure": "#D9534F", "warning": "#F0AD4E"},
  },
  "superhero-outline": {
    ink: "#FFF", border: "#E58748", arrow: "#DF691A",
    activation: "transparent",
    helpers: {"success": "#5CB85C", "failure": "#D9534F", "warning": "#F0AD4E"},
  },
  "toy": {
    page: "#DDDDDD", ink: "#000", border: "#454645", arrow: "#454645",
    activation: "#FFF",
  },
  "united": {
    ink: "#FFF", border: "#D24C1D", arrow: "#E95420",
    activation: "#9D968F",
    helpers: {"success": "#38B44A", "failure": "#DF382C", "warning": "#EFB73E"},
  },
  "vibrant": {
    page: "#FFFFFF", ink: "#000", border: "#454645", arrow: "#454645",
    activation: "#FFF",
  },
};
