// Hora do quarto: sábado, 16/10/2004, 14h07. PC, celular, TV, console e relógios leem daqui.
const DIA = new Date(2004, 9, 16).getTime();
export const relogio = { minutos: 14 * 60 + 7, agora() { return new Date(DIA + this.minutos * 60000); } };
