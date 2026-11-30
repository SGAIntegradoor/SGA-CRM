import axios from "axios";
import { capitalizeWords } from "../../utils/utils";
import { soloFecha } from "../../utils/fechas";

export const getAsesoresGanadores = async () => {
  try {
    const response = await axios.post(
      "/Users/getAsesoresGanadores",
      {
        headers: {
          "Content-Type": "application/json",
        },
      }
    );
    const { data } = response.data.data;
    return data.map((asesorGanador) => ({
      value: asesorGanador.usu_documento,
      label: capitalizeWords(asesorGanador.usu_nombre+' '+asesorGanador.usu_apellido),
      fecha_vinculacion: soloFecha(asesorGanador.usu_fch_creacion),
    }));
    
  } catch (error) {
    return error;
  }
};
