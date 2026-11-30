import axios from "axios";
import { soloFecha } from "../../utils/fechas";

export const getAsesoresSGA = async (unidadNegocio = null, type = "internal") => {
  try {
    const response = await axios.post(
      "/Users/getAllAsesoresSGA",
      {
        unidadNegocio,
        type,
      },
      {
        headers: {
          "Content-Type": "application/json",
        },
      }
    );
    const { data } = response.data.data;
    
    return data.map((asesorsga) => ({
      value: asesorsga.usu_documento,
      label: asesorsga.usu_nombre + " " + asesorsga.usu_apellido,
      fecha_vinculacion: soloFecha(asesorsga.usu_fch_creacion),
    }));
    
  } catch (error) {
    return error;
  }
};
