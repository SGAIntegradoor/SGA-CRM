import axios from "axios";
import { capitalizeWords } from "../../utils/utils";

export const getAsesoresPrincipiantes = async () => {
  try {
    const response = await axios.post(
      "/Users/getAsesoresPrincipiantes",
      {
        headers: {
          "Content-Type": "application/json",
        },
      }
    );
    const { data } = response.data.data;
    return data.map((asesorPrincipiante) => ({
      value: asesorPrincipiante.usu_documento,
      label: capitalizeWords(asesorPrincipiante.usu_nombre+' '+asesorPrincipiante.usu_apellido),
    }));
    
  } catch (error) {
    // Lista vacía: el Select usa .find y un objeto de error lo rompería
    console.error("getAsesoresPrincipiantes", error);
    return [];
  }
};
